"use strict";
// Local preview for this branch. Serve only the application's public files.
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const address = "127.0.0.1";
const port = 43127;
const files = new Map([
  ["/index.html", "text/html; charset=utf-8"],
  ["/styles.css", "text/css; charset=utf-8"],
  ["/app.js", "text/javascript; charset=utf-8"],
  ["/storage.js", "text/javascript; charset=utf-8"],
  ["/cloud.js", "text/javascript; charset=utf-8"],
  ["/logo.svg", "image/svg+xml"],
  ["/apple-touch-icon.png", "image/png"]
]);

const server = http.createServer((request, response) => {
  const name = request.url.split("?")[0];
  const file = name === "/" ? "/index.html" : name;
  if (request.headers.host !== address + ":" + port || !files.has(file) || !["GET","HEAD"].includes(request.method)) {
    response.writeHead(404).end();
    return;
  }
  fs.readFile(path.join(__dirname, file), (error, content) => {
    if (error) return response.writeHead(404).end();
    response.writeHead(200, {
      "Content-Type": files.get(file),
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    });
    response.end(request.method === "HEAD" ? undefined : content);
  });
});
server.on("error", err => {
  console.error(err.code === "EADDRINUSE" ? "Port 43127 ist schon belegt." : err.message);
  process.exitCode = 1;
});
server.listen(port, address, () => {
  console.log("Tasktracker mit Supabase öffnen unter http://" + address + ":" + port + "/");
  console.log("Beenden mit Strg+C");
});
