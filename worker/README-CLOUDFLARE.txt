Cloudflare Workers AI Konfiguration

Worker-Code: index.js
Wrangler-Konfiguration: wrangler.toml
Modell: @cf/zai-org/glm-4.7-flash
AI-Binding: AI

Kein separater Modell-API-Schlüssel erforderlich.
Im Cloudflare-Dashboard muss eine Workers-AI-Bindung mit dem Namen AI hinzugefügt werden.
Als Secret APP_ACCESS_CODE setzen. Als Textvariable ALLOWED_ORIGINS den exakten GitHub-Pages-Origin setzen.
Workers Free verwenden; keine kostenpflichtige Tarifaktivierung vornehmen.
