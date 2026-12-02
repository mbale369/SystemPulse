"""Local stdio integration tests. No AI connection or process-name opt-in.

--binary also tests a final portable/release executable. --extended exercises
handshake timeout, sustained calls and an output reader that stops consuming.
JSON Schema validation runs when jsonschema is already installed; never installs.
"""
import argparse
import json
import os
from pathlib import Path
import queue
import subprocess
import threading
import time

ROOT = Path(__file__).resolve().parents[1]
BINARY = ROOT / 'target/debug' / ('systempulse-mcp.exe' if os.name == 'nt' else 'systempulse-mcp')


class Client:
    def __init__(self, binary=BINARY):
        self.process = subprocess.Popen([str(binary)], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        self.queue = queue.Queue(maxsize=2048)
        self.stderr_size = 0
        def reader():
            for line in self.process.stdout:
                try:
                    self.queue.put(json.loads(line), timeout=2)
                except (ValueError, UnicodeDecodeError):
                    self.queue.put({'invalid_stdout': True}, timeout=2)
        def errors():
            for line in self.process.stderr:
                self.stderr_size += len(line)
        self.thread = threading.Thread(target=reader, daemon=True)
        self.stderr_thread = threading.Thread(target=errors, daemon=True)
        self.thread.start()
        self.stderr_thread.start()

    def send(self, message):
        self.process.stdin.write(json.dumps(message).encode() + b'\n')
        self.process.stdin.flush()

    def receive(self):
        message = self.queue.get(timeout=8)
        assert 'invalid_stdout' not in message, 'stdout must be JSON protocol only'
        return message

    def call(self, name, args, ident):
        self.send({'jsonrpc': '2.0', 'id': ident, 'method': 'tools/call', 'params': {'name': name, 'arguments': args}})
        result = self.receive()
        assert result.get('id') == ident, 'Response correlation failed'
        return result

    def initialize(self, version='2025-11-25'):
        self.send({'jsonrpc': '2.0', 'id': 1, 'method': 'initialize', 'params': {
            'protocolVersion': version, 'capabilities': {},
            'clientInfo': {'name': 'systempulse-local-test', 'version': '2'}}})
        response = self.receive()
        assert 'result' in response, 'Handshake failed'
        self.send({'jsonrpc': '2.0', 'method': 'notifications/initialized'})
        return response['result']['protocolVersion']

    def tools(self):
        self.send({'jsonrpc': '2.0', 'id': 2, 'method': 'tools/list', 'params': {}})
        return self.receive()['result']['tools']

    def close(self):
        try:
            self.process.stdin.close()
            self.process.wait(timeout=8)
            assert self.process.returncode == 0, 'Server shutdown failed'
        finally:
            if self.process.poll() is None:
                self.process.kill()
                self.process.wait(timeout=3)
            self.thread.join(timeout=2)
            self.stderr_thread.join(timeout=2)
            for stream in [self.process.stdout, self.process.stderr]:
                stream.close()


def standard(binary):
    for restart in range(2):
        client = Client(binary)
        try:
            protocol = client.initialize()
            tools = client.tools()
            assert len(tools) == 10
            assert all(t['annotations']['readOnlyHint'] and t['inputSchema']['additionalProperties'] is False and 'outputSchema' in t for t in tools)
            if restart:
                assert 'result' in client.call('get_collector_status', {}, 3)
                continue
            time.sleep(3.2)
            for ident, tool in enumerate(tools, 10):
                result = client.call(tool['name'], {}, ident)
                if tool['name'] == 'get_top_processes':
                    assert result['result']['isError'] is True
                else:
                    assert not result['result'].get('isError', False), tool['name']
                    assert 'structuredContent' in result['result']
                    assert len(json.dumps(result)) < 600_000
            for ident, (name, args) in enumerate([
                ('get_top_processes', {'limit': 51}),
                ('get_memory_status', {'path': '/etc/passwd'}),
                ('get_cpu_telemetry', {'command': 'unauthorized'}),
                ('get_health_history', {'limit': 0}),
                ('get_health_history', {'start_ms': 100, 'end_ms': 1}),
            ], 30):
                assert client.call(name, args, ident)['result']['isError'] is True
            assert client.call('nonexistent_tool', {}, 40)['error']['code'] == -32602
            client.send({'jsonrpc':'2.0','id':41,'method':'tools/list','params':{'cursor':'unsupported'}})
            assert client.receive()['error']['code'] == -32602
            for ident in range(50, 58):
                client.send({'jsonrpc': '2.0', 'id': ident, 'method': 'tools/call', 'params': {'name': 'get_collector_status', 'arguments': {}}})
            assert {client.receive()['id'] for _ in range(8)} == set(range(50, 58))
            client.process.stdin.write(b' ' * (70 * 1024) + b'\n')
            client.process.stdin.flush()
            assert 'result' in client.call('get_collector_status', {}, 60)
            print(f'PASS handshake={protocol}; discovery=10; privacy/parameters/protocol-errors/concurrency/oversize')
        finally:
            client.close()
    print('PASS restart and EOF shutdown')


def compatibility(binary):
    try:
        from jsonschema import Draft202012Validator
    except ImportError:
        Draft202012Validator = None
        print('SKIP outputSchema validation: jsonschema not installed (no implicit installation)')
    for version in ['2024-11-05', '2025-03-26', '2025-06-18', '2025-11-25', '2026-07-28']:
        c = Client(binary)
        try:
            negotiated = c.initialize(version)
            assert negotiated == ('2025-11-25' if version == '2026-07-28' else version)
            tools = c.tools()
            for i, tool in enumerate(tools, 10):
                reply = c.call(tool['name'], {}, i)['result']
                if tool['name'] == 'get_top_processes':
                    assert reply['isError']
                else:
                    # Initialization is asynchronous: await readiness without
                    # assuming the native sensor call has already completed.
                    for _ in range(40):
                        if not reply.get('isError'):
                            break
                        time.sleep(.1)
                        reply = c.call(tool['name'], {}, i)['result']
                    assert not reply.get('isError'), tool['name']
                    data = reply['structuredContent']
                    assert json.loads(reply['content'][0]['text']) == data
                    if Draft202012Validator:
                        Draft202012Validator(tool['outputSchema']).validate(data)
                    if tool['name'] == 'get_collector_status':
                        assert data['data']['capabilities']['platform']
            print(f'PASS protocol={version}; negotiated={negotiated}; structured/text' + ('/schemas' if Draft202012Validator else ''))
        finally:
            c.close()


def extended(binary):
    c = Client(binary)
    try:
        c.initialize()
        # More than the per-second quota, with a consuming reader. Correlation
        # and error responses must survive sustained pressure, not just 8 calls.
        for offset in range(3):
            for i in range(90):
                c.send({'jsonrpc':'2.0','id':1000+offset*90+i,'method':'tools/call','params':{'name':'get_collector_status','arguments':{}}})
            replies = [c.receive() for _ in range(90)]
            assert {r['id'] for r in replies} == set(range(1000+offset*90,1090+offset*90))
            assert any(r['result'].get('isError') for r in replies), 'Expected business quota refusals'
            assert any(not r['result'].get('isError') for r in replies)
        time.sleep(1.1)
        assert not c.call('get_collector_status', {}, 2000)['result'].get('isError')
        print('PASS sustained 270 calls; bounded admission/quota refusals; recovery')
    finally:
        c.close()
    # stdin stays open and no initialize arrives: the runtime must exit despite
    # Tokio's blocking stdin worker. Never attach to an external client.
    p = subprocess.Popen([str(binary)], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    try:
        p.wait(timeout=18)
        assert p.returncode != 0
        assert p.stdout.read() == b''
        print('PASS uninitialized client timeout with stdin still open')
    finally:
        if p.poll() is None:
            p.kill()
            p.wait(timeout=3)
        for stream in [p.stdin, p.stdout, p.stderr]:
            stream.close()
    # Fill stdout with discovery results; deliberately do not read them. A
    # producer thread keeps the test controller free to enforce its deadline.
    p = subprocess.Popen([str(binary)], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    def flood():
        try:
            messages = [
                {'jsonrpc':'2.0','id':1,'method':'initialize','params':{'protocolVersion':'2025-11-25','capabilities':{},'clientInfo':{'name':'slow-reader','version':'1'}}},
                {'jsonrpc':'2.0','method':'notifications/initialized'},
            ] + [{'jsonrpc':'2.0','id':i,'method':'tools/list','params':{}} for i in range(2,402)]
            for message in messages:
                p.stdin.write(json.dumps(message).encode()+b'\n')
                p.stdin.flush()
        except (BrokenPipeError, OSError, ValueError):
            pass
    producer = threading.Thread(target=flood, daemon=True)
    producer.start()
    try:
        p.wait(timeout=15)
        print('PASS stalled output reader terminates bounded session')
    finally:
        if p.poll() is None:
            p.kill()
            p.wait(timeout=3)
        producer.join(timeout=2)
        for stream in [p.stdin,p.stdout,p.stderr]:
            stream.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--binary', type=Path, default=BINARY)
    parser.add_argument('--extended', action='store_true')
    args = parser.parse_args()
    started = time.monotonic()
    standard(args.binary.resolve())
    compatibility(args.binary.resolve())
    if args.extended:
        extended(args.binary.resolve())
    print(f'PASS local stdio suite; elapsed={time.monotonic()-started:.3f}s')


if __name__ == '__main__':
    main()
