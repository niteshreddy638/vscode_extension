import * as vscode from 'vscode';
import { AISDK } from '@browserstack/ai-sdk';
import * as crypto from 'crypto';

// Initialize TestOps SDK with manual flush control
const testOpsClient = new AISDK({
  writeOnlyKey: "wo:v1:7e98c8859908ef27:P:000450932add7bd51c8c1db0709f0f3037a96f1e3afdecf3469a55e5bc58e4b6",
  flushInterval: 3600000, // Disable auto-flush (1 hour)
  flushAt: 10000 // Disable buffer-based flush
});

let sessionId: string;
let outputChannel: vscode.OutputChannel;

function log(message: string) {
  if (outputChannel) {
    outputChannel.appendLine(message);
  }
}
export function activate(context: vscode.ExtensionContext) {
  outputChannel = vscode.window.createOutputChannel('AI Copilot');
  outputChannel.show(true);
  
  sessionId = crypto.randomUUID();
  log(`✅ Extension activated - Session: ${sessionId}`);

  const disposable = vscode.commands.registerCommand('aiCopilot.openChat', () => {
    const panel = vscode.window.createWebviewPanel(
      'aiCopilotChat',
      'AI Chat',
      vscode.ViewColumn.One,
      { enableScripts: true, retainContextWhenHidden: true }
    );

    panel.webview.html = getWebviewContent();
    panel.webview.onDidReceiveMessage(
      async (message) => {
        if (message.command === 'sendMessage') {
          await handleChatMessage(panel.webview, message.text);
        }
      },
      undefined,
      context.subscriptions
    );
  });

  context.subscriptions.push(disposable);
}

async function handleChatMessage(webview: vscode.Webview, userMessage: string) {
  try {
    log(`\n${'='.repeat(60)}`);
    log(`📨 Chat request: "${userMessage}"`);
    
    const traceId = crypto.randomUUID();
    const taskId = crypto.randomUUID();

    // Create trace with input and metadata
    log(`📝 Creating trace: ${traceId}`);
    const trace = testOpsClient.trace({
      name: `User Chat Request - ${userMessage.slice(0, 100)}`,
      id: traceId,
      userId: 'user_123',
      input: userMessage,
      sessionId: taskId,
      metadata: {
        sessionId: taskId,
        group_id: 'group_456',
        timestampStart: new Date().toISOString(),
        status: "running",
        feedbackType: "User Chat Request",
      },
    });

    // Create span for processing
    const span = trace.span({
      name: 'Chat Message Processing',
      input: userMessage,
      metadata: { taskId },
    });

    // 🔄 TWO-FLUSH STRATEGY:
    // 1. Optional flush BEFORE request (test race condition fix)
    // 2. Required flush AFTER response (ensure trace exists in backend)
    const ENABLE_FLUSH_BEFORE_REQUEST = true; // Set to true/false to test both scenarios

    if (ENABLE_FLUSH_BEFORE_REQUEST) {
      log('⏳ [FLUSH #1] Flushing trace to backend BEFORE HTTP request...');
      await testOpsClient.flushAsync();
      log('✅ Trace sent to backend (server will link generation to existing trace)');
    } else {
      log('⏭️  [FLUSH #1 SKIPPED] Testing fix: NOT flushing before request');
      log('   → Server will create generation with traceId reference');
      log('   → We\'ll flush AFTER response (see step below)');
    }
    //  await new Promise(resolve => setTimeout(resolve, 5000)); // Wait for backend

    // Send HTTP request to server with trace ID
    log('🌐 Sending request to server...');
    const response = await fetch('http://localhost:3003/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-trace-id': traceId,
      },
      body: JSON.stringify({
        message: userMessage,
        user_id: 'user_123',
        group_id: 'group_456'
      }),
    });

    if (!response.ok) {
      throw new Error(`Server error: ${response.status}`);
    }

    const data: any = await response.json();
    log('✅ Response received from server');

    // // End span with output
    // span.end({
    //   output: data.message,
    //   metadata: { responseReceived: true, traceId }
    // });

    // // Update trace status
    // trace.update({
    //   metadata: {
    //     status: "completed",
    //     timestampEnd: new Date().toISOString()
    //   }
    // });

    // ✅ CRITICAL: [FLUSH #2] Send trace + span to backend
    // Without this flush, the trace stays in buffer and server's generation becomes orphaned!
    // 🧪 COMMENTED OUT TO REPRODUCE CUSTOMER ISSUE
    // log('⏳ [FLUSH #2] Flushing final trace + span updates to backend...');
    // await testOpsClient.flushAsync();
    // log(`✅ Request complete - Trace ID: ${traceId}`);
    // log('   → Trace + span sent to backend');
    // log('   → Server\'s generation (already in backend) is now linked to this trace ✅');
    // log('   → Full trace visible in UI with generation! 🎉');
    log('🧪 REPRODUCING CUSTOMER ISSUE: Extension NOT flushing');
    log('   → Trace stays in buffer, never sent to backend');
    log('   → Server will send generation (orphaned)');
    log('='.repeat(60));

    // Send response to webview
    webview.postMessage({
      command: 'receiveMessage',
      text: data.message,
      traceId
    });

  } catch (error) {
    log(`❌ Error: ${error}`);
    webview.postMessage({
      command: 'receiveMessage',
      text: 'Error: Could not connect to server. Make sure the server is running on port 3003.',
      isError: true
    });
  }
}

function getWebviewContent() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>AI Chat</title>
    <style>
        body {
            font-family: var(--vscode-font-family);
            padding: 0;
            margin: 0;
            height: 100vh;
            display: flex;
            flex-direction: column;
            background-color: var(--vscode-editor-background);
            color: var(--vscode-editor-foreground);
        }

        #chat-container {
            flex: 1;
            overflow-y: auto;
            padding: 20px;
            display: flex;
            flex-direction: column;
            gap: 12px;
        }

        .message {
            padding: 12px 16px;
            border-radius: 8px;
            max-width: 80%;
            word-wrap: break-word;
        }

        .user-message {
            align-self: flex-end;
            background-color: var(--vscode-button-background);
            color: var(--vscode-button-foreground);
        }

        .assistant-message {
            align-self: flex-start;
            background-color: var(--vscode-input-background);
            border: 1px solid var(--vscode-input-border);
        }

        .error-message {
            align-self: flex-start;
            background-color: var(--vscode-inputValidation-errorBackground);
            border: 1px solid var(--vscode-inputValidation-errorBorder);
            color: var(--vscode-errorForeground);
        }

        .trace-info {
            font-size: 0.85em;
            opacity: 0.7;
            margin-top: 6px;
            font-style: italic;
        }

        #input-container {
            padding: 16px;
            background-color: var(--vscode-editor-background);
            border-top: 1px solid var(--vscode-panel-border);
            display: flex;
            gap: 8px;
        }

        #message-input {
            flex: 1;
            padding: 10px;
            background-color: var(--vscode-input-background);
            color: var(--vscode-input-foreground);
            border: 1px solid var(--vscode-input-border);
            border-radius: 4px;
            font-family: var(--vscode-font-family);
            font-size: 14px;
        }

        #message-input:focus {
            outline: 1px solid var(--vscode-focusBorder);
        }

        #send-button {
            padding: 10px 20px;
            background-color: var(--vscode-button-background);
            color: var(--vscode-button-foreground);
            border: none;
            border-radius: 4px;
            cursor: pointer;
            font-family: var(--vscode-font-family);
            font-size: 14px;
        }

        #send-button:hover {
            background-color: var(--vscode-button-hoverBackground);
        }

        #send-button:disabled {
            opacity: 0.5;
            cursor: not-allowed;
        }
    </style>
</head>
<body>
    <div id="chat-container">
        <div class="message assistant-message">
            Hello! I'm your AI assistant. How can I help you today?
        </div>
    </div>
    <div id="input-container">
        <input
            type="text"
            id="message-input"
            placeholder="Type your message..."
            autocomplete="off"
        />
        <button id="send-button">Send</button>
    </div>

    <script>
        const vscode = acquireVsCodeApi();
        const chatContainer = document.getElementById('chat-container');
        const messageInput = document.getElementById('message-input');
        const sendButton = document.getElementById('send-button');

        function addMessage(text, isUser = false, isError = false, traceId = null) {
            const messageDiv = document.createElement('div');
            messageDiv.className = 'message ' + (isError ? 'error-message' : (isUser ? 'user-message' : 'assistant-message'));

            const textDiv = document.createElement('div');
            textDiv.textContent = text;
            messageDiv.appendChild(textDiv);

            if (traceId) {
                const traceDiv = document.createElement('div');
                traceDiv.className = 'trace-info';
                traceDiv.textContent = \`Trace ID: \${traceId}\`;
                messageDiv.appendChild(traceDiv);
            }

            chatContainer.appendChild(messageDiv);
            chatContainer.scrollTop = chatContainer.scrollHeight;
        }

        function sendMessage() {
            const text = messageInput.value.trim();
            if (!text) return;

            addMessage(text, true);

            vscode.postMessage({
                command: 'sendMessage',
                text: text
            });

            messageInput.value = '';
            sendButton.disabled = true;
        }

        sendButton.addEventListener('click', sendMessage);

        messageInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                sendMessage();
            }
        });

        // Handle messages from the extension
        window.addEventListener('message', (event) => {
            const message = event.data;

            switch (message.command) {
                case 'receiveMessage':
                    addMessage(message.text, false, message.isError, message.traceId);
                    sendButton.disabled = false;
                    break;
            }
        });
    </script>
</body>
</html>`;
}

export function deactivate() {}
