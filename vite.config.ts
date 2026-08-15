import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'fs'
import path from 'path'

function localUploadPlugin() {
  return {
    name: 'local-upload',
    configureServer(server: any) {
      server.middlewares.use((req: any, res: any, next: any) => {
        if (req.url === '/api/upload' && req.method === 'POST') {
          let body = '';
          req.on('data', (chunk: any) => {
            body += chunk;
          });
          req.on('end', () => {
            try {
              const data = JSON.parse(body);
              const { fileName, base64Data } = data;
              
              if (!fileName || !base64Data) {
                res.statusCode = 400;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ error: 'Missing fileName or base64Data' }));
                return;
              }
              
              const base64Parts = base64Data.split(';base64,');
              const mime = base64Parts[0].split(':')[1];
              const rawData = base64Parts[1];
              const buffer = Buffer.from(rawData, 'base64');
              
              const ext = path.extname(fileName) || (mime.includes('pdf') ? '.pdf' : '.png');
              const base = path.basename(fileName, ext);
              const uniqueFileName = `${base.replace(/\s+/g, '_')}_${Date.now()}${ext}`;
              
              const uploadDir = path.resolve(process.cwd(), 'public/labels');
              if (!fs.existsSync(uploadDir)) {
                fs.mkdirSync(uploadDir, { recursive: true });
              }
              
              const filePath = path.join(uploadDir, uniqueFileName);
              fs.writeFileSync(filePath, buffer);
              
              res.statusCode = 200;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ url: `/labels/${uniqueFileName}` }));
            } catch (err: any) {
              res.statusCode = 500;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ error: err.message || 'Server error' }));
            }
          });
        } else {
          next();
        }
      });
    }
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), localUploadPlugin()],
})

