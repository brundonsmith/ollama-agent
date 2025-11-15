#!/usr/bin/env bun
import { useState } from 'react';
import { render, Box, Text, useInput, useApp } from 'ink';
import { useChat } from './agent';

const ChatApp = () => {
	const [input, setInput] = useState('');
	const [isLoading, setIsLoading] = useState(false);
	const { exit } = useApp();

	const { messages, prompt } = useChat()

	const handleSubmit = async () => {
		const userMessage = input.trim();
		setInput('');
		setIsLoading(true);

		await prompt(userMessage)

		setIsLoading(false);
	};

	useInput((inputChar, key) => {
		if (key.ctrl && inputChar === 'c') {
			exit();
			return;
		}

		if (isLoading) return;

		if (key.return) {
			if (input.trim()) {
				handleSubmit();
			}
		} else if (key.backspace || key.delete) {
			setInput((prev) => prev.slice(0, -1));
		} else if (!key.ctrl && !key.meta && inputChar) {
			setInput((prev) => prev + inputChar);
		}
	});

	return (
		<Box flexDirection="column" padding={1}>
			<Box borderStyle="round" borderColor="cyan" flexDirection="column" padding={1}>
				<Text bold color="cyan">
					Ollama Chat (llama3.1:8b-instruct-q4_K_M)
				</Text>
				<Text dimColor>Type your message and press Enter. Ctrl+C to exit.</Text>
			</Box>

			<Box flexDirection="column" marginTop={1} marginBottom={1}>
				{messages.map((msg, idx) => (
					<Box key={idx} marginTop={1}>
						<Text bold color={msg.role === 'user' ? 'green' : 'blue'}>
							{msg.role === 'user' ? 'You' : 'Assistant'}:{' '}
						</Text>
						<Text>{msg.content}</Text>
					</Box>
				))}
				{isLoading && (
					<Box marginTop={1}>
						<Text dimColor>Assistant is typing...</Text>
					</Box>
				)}
			</Box>

			<Box borderStyle="single" borderColor="gray" paddingX={1}>
				<Text color="yellow">&gt; </Text>
				<Text>{input}</Text>
				<Text inverse={true}> </Text>
			</Box>
		</Box>
	);
};

if (process.stdin.isTTY && typeof process.stdin.resume === 'function') {
	process.stdin.resume();
}

const { waitUntilExit } = render(<ChatApp />);
await waitUntilExit();
