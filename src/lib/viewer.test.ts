import { describe, expect, it } from 'vitest';
import { readViewer, shortViewer } from './viewer.ts';

const COPIED = `Aurora Viewer 0.9.16
Release notes: https://example.com/v0.9.16

Build commit: abcdef123
Language: en

OS version: Windows 11
CPU: Some CPU
Concurrency: 16
Memory: 32 GB

Graphics card: Some card
Graphics driver: 1.2.3
Video memory: 8192 MB

Grid: Second Life
Region: A Quiet Place
Position: 128.0, 64.0, 22.0
Server version: 2026-12-01

Ping: 30 ms
`;

describe('the version of Aurora someone gives', () => {
	it('keeps what helps, and never where they are', () => {
		expect(readViewer(COPIED)).toBe(
			'Aurora Viewer 0.9.16 · Windows 11 · Some CPU · 32 GB · Some card · 1.2.3 · 8192 MB'
		);
	});

	it('is what they typed, without the place', () => {
		expect(readViewer(' 0.9.16 ')).toBe('0.9.16');
		expect(readViewer('Version: 0.9.16\nWindows 11')).toBe('Version: 0.9.16 · Windows 11');
		expect(readViewer('Region: A Quiet Place\r\nPosition: 1, 2, 3\r\nPing: 30 ms')).toBe(
			'Ping: 30 ms'
		);
		expect(readViewer('')).toBe('');
	});

	it('is never long', () => {
		expect(readViewer('x'.repeat(5000)).length).toBe(300);
	});
});

describe('the version under the title', () => {
	it('is short when they gave nothing else', () => {
		for (const typed of ['0.9.15', ' v0.9.15', 'Aurora 0.9.15', 'aurora viewer 0.9.15'])
			expect(shortViewer(typed), typed).toBe('Aurora 0.9.15');
		expect(shortViewer('0.9.16-beta.20261225.2')).toBe('Aurora 0.9.16-beta.20261225.2');
	});

	it('is nothing when they gave more, or nothing', () => {
		for (const typed of [null, '', '16', 'the last one', '0.9.16 · Windows 11 · Some CPU'])
			expect(shortViewer(typed), String(typed)).toBeUndefined();
	});
});
