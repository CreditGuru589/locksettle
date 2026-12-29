cf/xrpl-ws-browser.cjs is a copy of @xrplf/isomorphic's browser WebSocket wrapper (dist/ws/browser.js).
The Cloudflare build aliases "@xrplf/isomorphic/ws" to this file, because the Node build of that
package uses the "ws" library, which calls https.request (not available on Cloudflare Workers).
The browser wrapper uses the standard WebSocket API, which Workers support for outbound connections.
