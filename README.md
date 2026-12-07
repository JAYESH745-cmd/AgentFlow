# AgentFlow - No-Code AI Agent Builder

 Build powerful AI agents with visual workflows - no coding required. Connect API calls, add conditional logic, and create custom AI agents through an intuitive drag-and-drop interface.

> **Live :** [agent-flow-dev.vercel.app](https://agent-flow-main.vercel.app/)

##  What is AgentFlow?

AgentFlow solves a critical limitation of standard chatbots - they can't call APIs or handle conditional logic. With AgentFlow, you can create AI agents that:

-  Make dynamic API calls based on user input
-  Handle conditional branching (if-else logic)
-  Execute complex multi-step workflows
- Integrate with any REST API (GET/POST)

##  Key Features

### Visual Workflow Builder
Drag-and-drop interface powered by React Flow to create complex agent workflows without writing code.

### Ready-to-use templates
On the dashboard, open **Templates** to create an editable Customer Support,
Email Writer, Text Summarizer, or Idea Generator workflow. Templates use your
existing Groq setup and require no additional API keys. After creating one, open
Preview and select **Load Agent** before testing it in chat.

To edit a workflow, select a node to open its settings. Apply the node settings,
then select **Save Workflow**. To use an external API, add and connect an API
node, turn on its API key switch if needed, and enter that service's key there.
The Groq key is configured separately in `.env.local` or `.env`. After saving a
workflow, load the agent again in Preview to rebuild its configuration.

In the workflow editor, click a connecting line to select it. Use the panel at
the bottom to delete that connection or insert a new node between its endpoints.
For a While, If / Else, or User Approval node, connect the remaining branch
after inserting it. Save the workflow and reload the agent in Preview.

For an API whose item ID is part of its URL, use a path placeholder, for
example `https://jsonplaceholder.typicode.com/todos/{taskId}`. Save the API
node and workflow, then reload the agent in Preview so the parameter is added to
its configuration. The agent can then extract `taskId` from a request such as
“show task 2”. A fixed URL ending in `/1` always points to item 1.

### Real-time Agent Testing
Test your agents instantly with a built-in chat interface. See your workflows come to life in real-time.

### Dynamic API Integration
Connect any REST API with:
- GET/POST methods support
- Query parameters & headers
- API key management (query/header)
- Dynamic parameter extraction
- Request body templates for POST

### Conditional Logic
Add if-else nodes to create intelligent decision-making workflows based on user input or API responses.

### AI-Powered Processing
Integrated with Groq to:
- Extract parameters from natural language
- Format API responses conversationally
- Generate agent configurations automatically

## Tech Stack

- **Frontend:** Next.js 16, React, TypeScript, Tailwind CSS
- **Workflow Engine:** React Flow
- **AI:** Groq (default model: `openai/gpt-oss-20b`)
- **Database:** Convex (real-time)
- **Auth:** Clerk
- **Authentication:** Clerk and Convex

## Local setup

Install dependencies with `npm install`, then create a `.env.local` file with
the credentials for your Clerk and Convex projects and your Groq API key:

```env
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=
CLERK_SECRET_KEY=
NEXT_PUBLIC_CONVEX_URL=
GROQ_API_KEY=
GROQ_MODEL=openai/gpt-oss-20b
```

Run `npm run dev` to start the app. A production build also requires the Clerk
publishable key and Convex URL to be configured. Keep secret keys out of source
control. `NEXT_PUBLIC_APP_URL` is optional and sets the URL in integration code.
`GROQ_MODEL` is optional; the default is `openai/gpt-oss-20b`. The model is
served by Groq and does not require an OpenAI API key. Obtain the Groq key from
the [Groq console](https://console.groq.com/keys).

Configure the Clerk integration on the Convex deployment before using the app:

1. Enable Clerk's Convex integration (or create a Clerk JWT template named
   `convex`) and include verified email claims in the token.
2. Set `CLERK_JWT_ISSUER_DOMAIN` on the Convex deployment to your Clerk frontend
   API URL, then deploy the Convex functions and `auth.config.ts`. Configure
   development and production deployments separately.
3. Existing accounts are linked to their existing data on sign-in only when
   Clerk supplies a verified matching email. Accounts with unverified or duplicate
   emails require an administrator to resolve the records before migration.

See the [Convex Clerk setup guide](https://docs.convex.dev/auth/clerk). The SDK
endpoint now requires a valid Clerk session belonging to the agent owner. It is
not an anonymous public API, and the generated examples require a valid owner
session token.

Before using Groq, deploy the new Convex schema and functions with
`npx convex dev --once`. Groq calls are guarded by a shared rolling budget within that Convex
deployment: by default 20 requests/minute, 800 requests/day, 6,000 reserved
tokens/minute and 160,000 reserved tokens/day. Each model call reserves the
UTF-8 byte length of its messages plus an output allowance, so the token estimate
is deliberately conservative. Chat history and tool-response excerpts are
bounded to conserve tokens, and a tool-assisted chat can use two model calls.
Requests exceeding the budget receive a `429` with `Retry-After` rather than
being automatically retried. Oversized single requests receive a `413`.

Adjust `GROQ_RPM_LIMIT`, `GROQ_RPD_LIMIT`, `GROQ_TPM_LIMIT`, and
`GROQ_TPD_LIMIT` as environment variables **on the Convex deployment** if your
Groq account's limits are lower or if you want different caps. The requests/day
cap cannot exceed 5,000 because this implementation stores rolling usage in a
single Convex document. These limits are shared by users of one Convex deployment,
not across different deployments or other applications using the same Groq
organization. Groq remains the final authority and may return `429` sooner;
check your [Groq account limits](https://console.groq.com/settings/limits) and
apply a spend limit there if desired. Different models can have different limits.

Workflow conditions support one comparison such as `data.age >= 18` or
`data.country === 'India'`, or a truthiness check such as `data.approved`.
Unsupported conditions fail closed. Tool requests reject private or reserved IP
addresses and redirects. API keys are still stored as part of the agent's
configuration in Convex, so restrict deployment access and rotate any keys that
may have been exposed by earlier versions.

### While loops and approvals

Workflows containing a While or User Approval node follow the saved connections
in Preview. Connect every node, including both labeled paths on condition,
While, and Approval nodes, and include exactly one Start and at least one End.
For a While node, connect **Body** through the steps to repeat and back to the
same While node; connect **Exit** to the next step. For example, the condition
`data.iteration < 3` runs the body three times. The counter starts at zero when
the condition is checked. Set the maximum iterations from 1 to 10; the run stops
with an error if the condition is still true at that limit. A workflow also has
a 50-step limit.

A User Approval node pauses until the signed-in agent owner chooses **Approve**
or **Reject** in Preview. Connect both paths, even if one leads directly to an
End node. The pending run survives a page refresh. Finish or cancel it before
saving changes to that workflow. On failure, API requests already made may have
had an effect; check the external service before starting again. Each agent or
parameter-extraction step may make a Groq request and uses the existing budget.
Other workflows continue to use the existing chat execution path.
Greetings receive a reply without starting a workflow. Clear requests for a
named read-only API can start a loop/approval workflow directly; other messages
use a small Groq intent check, and ambiguous requests ask for clarification.
The check uses one additional Groq request and can occasionally misinterpret a
message, so review approval prompts before accepting them.

Deploy the updated Convex schema and functions before using these nodes (for a
development deployment, run `npx convex dev --once`). Restart the Next.js server
after updating its code or environment. Pending approvals use `CLERK_SECRET_KEY`
to protect saved state; changing that key invalidates existing pending runs.

The current free-agent limit is enforced in the UI only; do not rely on it for
billing until plan quotas are enforced on the server.

##  How It Works

1. **Build Visual Workflow** - Connect nodes: Start → Agent → API → If-Else → End
2. **Configure Settings** - Set up API endpoints, parameters, and conditional logic
3. **Generate Agent** - AI converts your workflow into executable configuration
4. **Test & Deploy** - Chat with your agent and iterate on the fly

### Architecture Flow
```
User Message
    ↓
ChatUi → /api/chat
    ↓
Groq decides: Use tool with extracted parameters
    ↓
The server executes the selected tool
    ↓
Replace placeholders with actual values
    ↓
HTTP Request to external API
    ↓
API Response
    ↓
Groq formats the response conversationally
    ↓
Display to user
```

![](./public/s1.png)
![](./public/s2.png)
![](./public/s3.png)
![](./public/s4.png)
![](./public/s5.png)
![](./public/s6.png)

##  Use Cases

- **Customer Support Automation** - Integrate with CRM APIs
- **Data Retrieval Agents** - Fetch from multiple data sources
- **Booking & Reservation Systems** - Handle complex conditional flows
- **Real-time Information Bots** - Weather, stocks, news, etc.
- **Workflow Automation** - Multi-step business processes

##  Security & Performance

- User authentication and agent ownership checks
- Input validation for tool requests
- Real-time data synchronization

## Project Highlights


- **Node-based architecture** for infinite workflow possibilities
- **AI-powered config generation** - Groq converts visual flows to agent configuration
- **Real-time collaboration ready** - Built on Convex's real-time infrastructure
- **Usage controls** - Shared Groq budget, authentication and error handling



---
