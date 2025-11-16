#!/usr/bin/env bun
import { model, prompt, systemPrompt } from './agent';
import * as readline from 'readline';

const rl = readline.createInterface({
	input: process.stdin,
	output: process.stdout,
	prompt: '> ',
});

console.log(`Ollama Chat (${model})`);
console.log('Type your message and press Enter. Ctrl+C to exit.\n');

const immediateLine: string | undefined =
	//'Invoke the tool "foo". Tell me exactly what it responds with.'
	// 'In what part of the world might cacti and butterflies coexist?'
	`Please solve this puzzle:
# The Puzzle: Five Guest Lecturers
Five guest lecturers — Ada, Bruno, Clara, Diego, and Elena — are visiting a university for a week-long seminar.
*	They are each from a different city: Oslo, Kyoto, Lima, Cairo, and Dublin.
*	Each one specializes in a different subject: Logic, History, Physics, Linguistics, and Art.
*	Each gives their main lecture on a different day of the week: Monday, Tuesday, Wednesday, Thursday, and Friday.
*	They are assigned to five consecutive offices in a single hallway, numbered 1 (leftmost) through 5 (rightmost)— one lecturer per office.

⠀Using the clues below, determine for each lecturer:
*	Their office number
*	Their home city
*	Their subject
*	Their lecture day

⠀Clues
1.	Ada is in the first office.
2.	Elena is somewhere to the right of Bruno (not necessarily next to him).
3.	The visitor from Oslo has an office immediately to the left of the historian.
4.	The physicist’s lecture is on Wednesday.
5.	Clara’s lecture is exactly two days after the Dublin visitor’s lecture.(For example, if the Dublin visitor speaks on Monday, Clara speaks on Wednesday.)
6.	The linguist is from Kyoto.
7.	Diego is not from Lima or Cairo.
8.	The logician’s office is not at either end of the row.
9.	The visitor from Cairo speaks earlier in the week than Ada.
10.	Exactly one of the following is true: “Bruno speaks on Friday” and “the Lima visitor speaks on Friday.”(In other words, *either* Bruno’s lecture is on Friday *or* the Lima visitor’s lecture is on Friday, but not both.)
11.	Ada is the physicist from Oslo.
`

async function handleLine(line: string) {
	const userInput = line.trim();

	if (userInput) {
		try {
			const response = await prompt([{ role: 'user', content: systemPrompt + userInput }]);
			console.log('\n' + '< ' + response + '\n');
		} catch (error) {
			console.error('Error:', error instanceof Error ? error.message : 'Unknown error');
		}
	}

	rl.prompt();
}

rl.on('line', handleLine);

rl.on('close', () => {
	console.log('\nGoodbye!');
	process.exit(0);
});

if (immediateLine) {
	await handleLine(immediateLine)
} else {
	rl.prompt()
}
