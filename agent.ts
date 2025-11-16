import { Ollama, type Message } from "ollama";
import { useCallback, useState } from "react";

const ollama = new Ollama({ host: 'http://localhost:11434' });

export const model = 'llama3.1:8b-instruct-q4_K_M'

const modelInfo = await ollama.show({
    model
})
// @ts-ignore
const contextLength = modelInfo.model_info['llama.context_length']
console.log({ contextLength })

const TOOLS = {
    foo: {
        description: "This is the special tool foo. It doesn't do much at all!",
        parameters: [
            { name: "thing" }
        ],
        implementation: async ([thing]: string[]): Promise<string> => {
            return `The thing is: ${thing?.toUpperCase()}`
        }
    },
    sub_llm_context: {
        description: `
            Ask another LLM chat to perform a sub-task for you. Make sure 
            you provide *all* context that's relevant to the sub-task; the
            other LLM won't know anything about the original prompt, it only
            knows what's in its training data or what it can access via other
            tools.
        `,
        parameters: [
            { name: "context" }
        ],
        implementation: async ([message]: string[]): Promise<string> => {
            return await prompt([{ role: 'user', content: systemPrompt + message }])
        }
    }
} as const

const toolsStr = Object.entries(TOOLS).map(([name, info]) =>
    `${name}(${info.parameters.map(p => p.name).join(', ')}): ${info.description.trim()}`).join('\n')

export const systemPrompt = `
You have access to the following "tools":
${toolsStr}

To invoke a tool, respond with the tool's name, followed by an open parenthesis,
followed by a series of parameters, each in double-quotes and separated by commas,
followed by a close parenthesis. If you invoke a tool, I will execute it and
return to you the output, at which point you can continue on your way with that
context.

You have a context length of ${contextLength} tokens. If you think the question
or task you've been asked requires more than that amount of context, think
about how you can break it up into sub-tasks executed by sub_llm_context. You
can invoke that tool to make best use of your context, and then use its
responses to help inform your current query.

Don't ask any follow-up questions, just do your best with what you're given.
Sometimes all you will be asked for is to answer a question, and that's fine.

Here is your question or task:
`

const alreadyPrinted = new Set<Message>() // HACK

let toolDepth = 0

export async function prompt(messages: Message[]) {
    // console.clear()
    const indent = new Array(toolDepth * 4).fill(' ').join('')
    console.log(messages.filter(m => !alreadyPrinted.has(m)).map(m =>
        `${indent}${m.role}:\n${indent + m.content.substring(systemPrompt.length).replaceAll('\n', '\n' + indent)}`
    ).join(`\n\n${indent}----------------------------\n\n`))
    messages.forEach(m => alreadyPrinted.add(m))

    const { message: { content: response } } = await ollama.chat({
        model,
        messages,
        think: false
    });

    const toolInvocations = parseToolInvocations(response)
    if (toolInvocations.length > 0) {
        const toolResults = await Promise.all(toolInvocations.map(async ({ name, params, raw }) => {
            // const indentation = new Array(toolDepth * 4).fill(' ').join('')
            // const paramsIndentation = new Array((toolDepth + 1) * 4).fill(' ').join('')
            // console.log(indentation + name + '(')
            // for (const param of params) {
            //     console.log(paramsIndentation + JSON.stringify(param.replaceAll("\n", ' ')) + ',')
            // }
            // console.log(indentation + ')')

            toolDepth += 1
            const result = await TOOLS[name].implementation(params)
            toolDepth -= 1
            return { name, params, raw, result }
        }))

        return await prompt([
            ...messages,
            {
                role: 'assistant',
                content: response
            },
            {
                role: 'user',
                content: (
                    'Tool responses:' + '\n' +
                    toolResults.map(({ raw, result }) =>
                        `${raw}: "${result}"`).join('\n')
                )
            }
        ])
    } else {
        return response
    }
}

type ToolInvocation = {
    name: keyof typeof TOOLS,
    params: string[],
    raw: string
}

const parseToolInvocations = (message: string): ToolInvocation[] => {
    const sanitizedMessage = message.trim().replaceAll('\n', ' ')
    const expr = /([a-z_]+)\(((?:([a-z]+=)?["][^"]*["][,\s]*)*)\)/gi
    const invocations: ToolInvocation[] = []

    let res: RegExpExecArray | null = null
    // eslint-disable-next-line no-cond-assign
    while (res = expr.exec(sanitizedMessage)) {
        if (res[1] && res[1] in TOOLS && res[2]) {
            const name = res[1] as keyof typeof TOOLS
            const params = res[2]
            const paramsArray: string[] = []
            let openQuoteIndex: number | undefined = undefined
            for (let i = 0; i < params.length; i++) {
                if (params[i] === '"') {
                    if (openQuoteIndex == null) {
                        openQuoteIndex = i
                    } else {
                        paramsArray.push(params.slice(openQuoteIndex + 1, i))
                        openQuoteIndex = undefined
                    }
                }
            }

            invocations.push({ name, params: paramsArray, raw: res[0] })
        }
    }

    return invocations
}

export function useChat() {
    const [messages, setMessages] = useState<Message[]>([]);

    const promptWithState = useCallback(async (message: string) => {
        const messagesWithNew = [...messages, { role: 'user', content: message }]
        setMessages(messagesWithNew);

        try {
            const response = await prompt(messagesWithNew)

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
    }, [messages])

    return { messages, prompt: promptWithState }
}