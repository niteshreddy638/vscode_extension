# AI Copilot Chat VSCode Extension

A simple VSCode extension with a chat interface that sends traces to BrowserStack AI SDK.

## Project Structure

```
.
├── extension/          # VSCode Extension
│   ├── src/
│   │   └── extension.ts
│   ├── package.json
│   ├── tsconfig.json
│   └── esbuild.config.mjs
│
└── server/            # Node.js Server
    ├── app.mjs
    ├── package.json
    ├── esbuild.config.mjs
    └── .env.example
```

## Setup Instructions

### 1. Server Setup

```bash
cd server

# Install dependencies
npm install

# Create .env file from example
cp .env.example .env

# Edit .env and add your API keys
# AISDK_PUBLIC_KEY=your_public_key
# AISDK_SECRET_KEY=your_secret_key
# OPENAI_API_KEY=your_openai_key
# PORT=3001
```

### 2. Extension Setup

```bash
cd extension

# Install dependencies
npm install

# Build the extension
npm run build
```

## Running the Application

### Start the Server

```bash
cd server
npm start
```

You should see logs like:
```
=== Initializing AI Copilot Server ===
📦 Initializing BrowserStack AI SDK...
✅ AI SDK initialized successfully
📦 Initializing OpenAI client...
✅ OpenAI client initialized successfully
🚀 Server is running on http://localhost:3001
```

### Run the Extension

1. Open the `extension` folder in VSCode
2. Press `F5` to start debugging (this will open a new VSCode window)
3. In the new window, press `Cmd+Shift+P` (Mac) or `Ctrl+Shift+P` (Windows/Linux)
4. Type "Open AI Chat" and select the command
5. Start chatting!

## How It Works

1. **User sends a message** in the VSCode chat UI
2. **Extension** sends the message to the server at `http://localhost:3001/chat`
3. **Server**:
   - Creates a trace using BrowserStack AI SDK
   - Calls OpenAI API to get a response
   - Logs the generation data to the trace
   - Returns the response with trace ID
4. **Extension** displays the response and trace ID in the chat UI

## Trace Logging

The server logs detailed information about each request:

```
📨 NEW CHAT REQUEST [1234567890]
User message: "Hello"
🔍 Creating trace with ID: trace-1234567890-abc123xyz
✅ Trace created successfully
🤖 Calling OpenAI API...
✅ OpenAI response received in 1250ms
📊 Logging generation to trace...
✅ Generation logged to trace
```

Each trace includes:
- User query
- OpenAI model used
- Input/output messages
- Token usage
- Response time
- Metadata (traceId, requestId)

## Building for Production

### Server (if needed)

```bash
cd server
npm run build  # Creates app.cjs
node app.cjs   # Run the bundled version
```

### Extension

```bash
cd extension
npm run build

# Package the extension (requires vsce)
npm install -g @vscode/vsce
vsce package
```

This creates a `.vsix` file that can be installed in VSCode.

## Development

### Watch mode for Extension

```bash
cd extension
npm run watch
```

This will automatically rebuild when you make changes to the extension code.

## Troubleshooting

**Extension can't connect to server:**
- Make sure the server is running on port 3001
- Check the server logs for errors

**OpenAI errors:**
- Verify your `OPENAI_API_KEY` is correct in `.env`
- Check you have API credits available

**Trace not showing:**
- Verify `AISDK_PUBLIC_KEY` and `AISDK_SECRET_KEY` are correct
- Check the server logs for trace creation errors

## Notes for Customers

This setup mirrors how customers can integrate the BrowserStack AI SDK into their own VSCode extensions:

1. **Import syntax**: Both server and extension use ES modules (`import`)
2. **esbuild**: Extension bundles TypeScript → CommonJS for VSCode compatibility
3. **Server bundling**: Optional, can bundle with esbuild if needed
4. **Trace pattern**: Create trace → log generation → optionally end trace

The trace logging pattern shown here can be adapted to any chat/LLM application.
