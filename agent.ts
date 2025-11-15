import { Ollama } from "ollama";
import { useCallback, useState } from "react";

const ollama = new Ollama({ host: 'http://localhost:11434' });

const model = 'llama3.1:8b-instruct-q4_K_M'

interface Message {
    role: 'user' | 'assistant';
    content: string;
}

let toolDepth = 0

const TOOLS = {
    sub_llm_context: {
        description: `
            Ask another LLM chat to perform a sub-task for you. Provide any
            context that's relevant to the sub-task, but only the context
            that's relevant.
        `,
        parameters: [
            { name: "context" }
        ],
        implementation: async ([message]: string[]): Promise<string> => {
            const { message: { content: response } } = await ollama.chat({
                model,
                messages: [{ role: 'user', content: systemPrompt + message }],
            });

            const toolInvocation = parseToolInvocation(response)
            if (toolInvocation) {
                const indentation = new Array(toolDepth * 4).fill(' ').join('')
                const paramsIndentation = new Array((toolDepth + 1) * 4).fill(' ').join('')
                console.log(indentation + toolInvocation.name + '(')
                for (const param of toolInvocation.params) {
                    console.log(paramsIndentation + JSON.stringify(param) + ',')
                }
                console.log(indentation + ')')

                toolDepth += 1
                const res = await TOOLS[toolInvocation.name].implementation(toolInvocation.params)
                toolDepth -= 1
                return res
            } else {
                return response
            }
        }
    }
} as const

const toolsStr = Object.entries(TOOLS).map(([name, info]) =>
    `${name}(${info.parameters.map(p => p.name).join(', ')}): ${info.description.trim()}`).join('\n')

const systemPrompt = `
You have access to the following "tools":
${toolsStr}

To invoke a tool, respond with the tool's name, followed by an open parenthesis,
followed by a series of parameters, each in quotes and separated by commas,
followed by a close parenthesis. If you invoke a tool, I will execute it and
return to you the output, at which point you can continue on your way with that
context.

Whenever you're provided a non-trivial task, think about how you can break it
up into sub-tasks executed by tools. In particular, use sub_llm_context to
focus in on pieces of the problem before combining them back into a solution.

Don't ask any follow-up questions, just do your best with what you're given.
`

type ToolInvocation = {
    name: keyof typeof TOOLS,
    params: string[]
}

const parseToolInvocation = (message: string): ToolInvocation | undefined => {
    const expr = /([a-z_]+)\(((?:([a-z]+=)?"[^"]*"[,\s]*)*)\)/gi
    const res = expr.exec(message.trim().replaceAll('\n', ' '))

    if (res != null) {
        console.log("found tool invocation: " + res[0])
        if (res[1] in TOOLS) {
            const name = res[1] as keyof typeof TOOLS
            const params = res[2]
            const paramsArray: string[] = []
            let openQuoteIndex: number | undefined = undefined
            for (let i = 0; i < params.length; i++) {
                if (params[i] === '"') {
                    if (openQuoteIndex == null) {
                        openQuoteIndex = i
                    } else {
                        paramsArray.push(params.slice(openQuoteIndex + 1), i - 1)
                        openQuoteIndex = undefined
                    }
                }
            }
            console.log(`parseToolInvocation(${message}) -> ${JSON.stringify({ name, params: paramsArray })}`)
            return { name, params: paramsArray }
        }
    }
}

export function useChat() {
    const [messages, setMessages] = useState<Message[]>([]);

    const prompt = useCallback(async (message: string) => {
        setMessages((prev) => [...prev, { role: 'user', content: message }]);

        try {
            const response = await TOOLS.sub_llm_context.implementation([systemPrompt + message])

            setMessages((prev) => [
                ...prev,
                { role: 'assistant', content: response },
            ]);
        } catch (error) {
            setMessages((prev) => [
                ...prev,
                {
                    role: 'assistant',
                    content: `Error: ${error instanceof Error ? error.message : 'Unknown error'}`,
                },
            ]);
        }
    }, [])

    return { messages, prompt }
}