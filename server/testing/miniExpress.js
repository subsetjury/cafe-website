// Express giả tối thiểu (chỉ đủ cho src/app.js và src/routes/*) để chạy kiểm thử HTTP khi chưa cài được express.
import http from 'node:http';

function compile(path, end) {
  const keys = [];
  const src = path.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; });
  return { keys, re: new RegExp(`^${src}${end ? '/?$' : '(?=/|$)'}`) };
}

class RouterImpl {
  constructor() { this.stack = []; }
  use(a, b) { this.stack.push(typeof a === 'string' ? { kind: 'use', path: a, fn: b } : { kind: 'use', path: '', fn: a }); return this; }
  get(path, ...fns) { this.stack.push({ kind: 'route', method: 'GET', path, fns }); return this; }
  post(path, ...fns) { this.stack.push({ kind: 'route', method: 'POST', path, fns }); return this; }
  put(path, ...fns) { this.stack.push({ kind: 'route', method: 'PUT', path, fns }); return this; }
  delete(path, ...fns) { this.stack.push({ kind: 'route', method: 'DELETE', path, fns }); return this; }

  handle(req, res, done) {
    let i = 0;
    const next = (err) => {
      const layer = this.stack[i++];
      if (!layer) return done(err);
      const url = req.pathname;
      if (layer.kind === 'use') {
        const m = layer.path ? compile(layer.path, false).re.exec(url) : [''];
        if (!m) return next(err);
        req.pathname = layer.path ? url.slice(m[0].length) || '/' : url;
        const after = (e) => { req.pathname = url; next(e); };
        const fn = layer.fn;
        if (typeof fn.handle === 'function') return err ? after(err) : fn.handle(req, res, after);
        if (fn.length === 4) return err ? fn(err, req, res, after) : after();
        if (err) return after(err);
        try { fn(req, res, after); } catch (e) { after(e); }
        return;
      }
      if (err || req.method !== layer.method) return next(err);
      const { keys, re } = compile(layer.path, true);
      const m = re.exec(url);
      if (!m) return next();
      req.params = Object.fromEntries(keys.map((k, n) => [k, decodeURIComponent(m[n + 1])]));
      let j = 0;
      const step = (e) => {
        const fn = layer.fns[j++];
        if (e || !fn) return next(e);
        try { fn(req, res, step); } catch (x) { next(x); }
      };
      step();
    };
    next();
  }
}

function express() {
  const app = new RouterImpl();
  app.listen = (port, cb) => {
    const server = http.createServer((req, res) => {
      const u = new URL(req.url, 'http://x');
      req.pathname = u.pathname;
      req.query = Object.fromEntries(u.searchParams);
      res.status = (c) => { res.statusCode = c; return res; };
      res.json = (o) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(o)); };
      app.handle(req, res, (err) => { res.statusCode = err ? 500 : 404; res.end(); });
    });
    return server.listen(port, cb);
  };
  return app;
}
export const Router = () => new RouterImpl();
express.Router = Router;
express.json = () => (req, _res, next) => {
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    req.body = {};
    const raw = Buffer.concat(chunks).toString('utf8');
    if (!raw) return next();
    try { req.body = JSON.parse(raw); next(); } catch { next(Object.assign(new Error('bad json'), { type: 'entity.parse.failed' })); }
  });
};

export default express;
