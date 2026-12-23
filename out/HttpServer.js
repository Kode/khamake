"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.HttpServer = void 0;
const fs = require("fs");
const path = require("path");
const http_1 = require("http");
const url_1 = require("url");
class HttpServer extends http_1.Server {
    constructor(dir) {
        super();
        this.root = path.resolve(dir);
        this.on('request', (req, res) => {
            this.serveFiles(req, res).catch(err => this.fileError(res, err));
        });
    }
    async serveFiles(req, res) {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        if (req.method !== 'GET' && req.method !== 'HEAD') {
            return this.finish(res, 405);
        }
        const parsed = this.parseRequestUrl(req.url);
        if (!parsed)
            return this.finish(res, 400);
        const { url, pathname } = parsed;
        // In watch mode the build directory may not exist when the server starts
        const root = await fs.promises.realpath(this.root);
        const hasTrailingSlash = url.pathname.endsWith('/');
        const file = path.join(root, pathname, hasTrailingSlash ? 'index.html' : '');
        // Resolve symlinks and check so links cannot escape root
        const target = await fs.promises.realpath(file);
        if (!this.isChildOf(root, target))
            return this.finish(res, 403);
        const stats = await fs.promises.stat(target);
        if (res.destroyed)
            return;
        if (stats.isDirectory() && !hasTrailingSlash) {
            res.setHeader('Location', url.pathname + '/' + url.search);
            return this.finish(res, 301);
        }
        if (!stats.isFile())
            return this.finish(res, 404);
        const type = mimeTypes[path.extname(file).toLowerCase()] || 'application/octet-stream';
        this.serveFile(req, res, target, type, stats);
    }
    parseRequestUrl(rawUrl) {
        if (!rawUrl)
            return null;
        try {
            const url = new url_1.URL(rawUrl, 'http://localhost');
            return { url, pathname: decodeURIComponent(url.pathname) };
        }
        catch (error) {
            return null;
        }
    }
    isChildOf(root, file) {
        const rel = path.relative(root, file);
        return rel !== '' && rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel);
    }
    serveFile(req, res, file, type, stats) {
        const size = stats.size;
        const etag = `"${stats.ino}-${size}-${stats.mtimeMs}"`;
        res.setHeader('Cache-Control', 'max-age=0');
        res.setHeader('ETag', etag);
        res.setHeader('Accept-Ranges', 'bytes');
        const tag = req.headers['if-none-match'];
        if (tag === etag || tag === '*')
            return this.finish(res, 304);
        const ifRange = req.headers['if-range'];
        const range = !ifRange || ifRange === etag ? this.parseRange(req.headers.range, size) : null;
        if (range) {
            if (range.start > range.end) {
                res.setHeader('Content-Range', `bytes */${size}`);
                return this.finish(res, 416);
            }
            res.statusCode = 206;
            res.setHeader('Content-Range', `bytes ${range.start}-${range.end}/${size}`);
        }
        res.setHeader('Content-Type', type);
        res.setHeader('Content-Length', range ? range.end - range.start + 1 : size);
        if (req.method === 'HEAD' || size === 0)
            return res.end();
        // Use stat size so concurrent watch writes do not exceed Content-Length
        const stream = fs.createReadStream(file, range || { start: 0, end: size - 1 });
        stream.on('error', err => this.fileError(res, err));
        res.once('close', () => stream.destroy());
        stream.pipe(res);
    }
    parseRange(header, size) {
        const match = /^bytes=(\d*)-(\d*)$/i.exec(header || '');
        if (!match || (!match[1] && !match[2]))
            return null;
        if (!match[1])
            return { start: Math.max(0, size - Number(match[2])), end: size - 1 };
        const end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
        return { start: Number(match[1]), end };
    }
    fileError(res, err) {
        if (res.headersSent)
            return res.destroy();
        for (const header of res.getHeaderNames())
            res.removeHeader(header);
        if (err.code === 'ENOENT' || err.code === 'ENOTDIR')
            return this.finish(res, 404);
        if (err.code === 'EACCES' || err.code === 'EPERM')
            return this.finish(res, 403);
        this.finish(res, 500);
    }
    finish(res, status) {
        res.statusCode = status;
        res.end();
    }
}
exports.HttpServer = HttpServer;
const mimeTypes = {
    '.html': 'text/html; charset=utf-8',
    '.htm': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.mjs': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.map': 'application/json; charset=utf-8',
    '.txt': 'text/plain; charset=utf-8',
    '.csv': 'text/csv; charset=utf-8',
    '.xml': 'application/xml; charset=utf-8',
    '.webmanifest': 'application/manifest+json; charset=utf-8',
    '.wasm': 'application/wasm',
    '.glb': 'model/gltf-binary',
    '.gltf': 'model/gltf+json',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.bmp': 'image/bmp',
    '.webp': 'image/webp',
    '.avif': 'image/avif',
    '.svg': 'image/svg+xml; charset=utf-8',
    '.ico': 'image/x-icon',
    '.wav': 'audio/wav',
    '.mp3': 'audio/mpeg',
    '.m4a': 'audio/mp4',
    '.aac': 'audio/aac',
    '.flac': 'audio/flac',
    '.ogg': 'audio/ogg',
    '.opus': 'audio/ogg',
    '.weba': 'audio/webm',
    '.mp4': 'video/mp4',
    '.ogv': 'video/ogg',
    '.webm': 'video/webm',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.ttf': 'font/ttf',
    '.otf': 'font/otf',
    '.eot': 'application/vnd.ms-fontobject'
};
//# sourceMappingURL=HttpServer.js.map