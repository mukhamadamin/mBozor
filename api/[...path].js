module.exports = async function handler(req, res) {
  const baseUrl = String(process.env.BACKEND_BASE_URL || "").trim();
  if (!baseUrl) {
    res.status(500).json({ error: "missing_BACKEND_BASE_URL" });
    return;
  }

  const cleanBase = baseUrl.replace(/\/+$/, "");
  const pathParts = Array.isArray(req.query.path) ? req.query.path : req.query.path ? [req.query.path] : [];
  const pathJoined = pathParts.map((x) => encodeURIComponent(String(x))).join("/");
  const query = new URLSearchParams();

  for (const [key, value] of Object.entries(req.query || {})) {
    if (key === "path") continue;
    if (Array.isArray(value)) {
      for (const item of value) query.append(key, String(item));
      continue;
    }
    if (value !== undefined) query.append(key, String(value));
  }

  const target = `${cleanBase}/api/${pathJoined}${query.toString() ? `?${query.toString()}` : ""}`;
  const headers = {};
  const forwardHeaderNames = ["content-type", "accept", "x-telegram-init-data", "authorization"];
  for (const name of forwardHeaderNames) {
    const value = req.headers[name];
    if (typeof value === "string" && value.length) headers[name] = value;
  }

  const init = { method: req.method, headers };
  if (req.method !== "GET" && req.method !== "HEAD") {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = Buffer.concat(chunks);
    if (body.length) init.body = body;
  }

  try {
    const upstream = await fetch(target, init);
    res.status(upstream.status);

    const passthrough = ["content-type", "content-disposition", "cache-control"];
    for (const name of passthrough) {
      const value = upstream.headers.get(name);
      if (value) res.setHeader(name, value);
    }

    const data = Buffer.from(await upstream.arrayBuffer());
    res.send(data);
  } catch (error) {
    res.status(502).json({ error: "upstream_unreachable", detail: String(error?.message || error) });
  }
};
