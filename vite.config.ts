import { defineConfig,loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { createApi } from './server/api.mjs';
import { createAiServiceFromEnv } from './server/ai.mjs';

export default defineConfig(({mode})=>{
  const env={...loadEnv(mode,process.cwd(),['AI_PROVIDER','OPENAI_','GEMINI_']),...process.env};
  const makeApi=()=>createApi(undefined,{ai:createAiServiceFromEnv(env)});
  return {
    server:{fs:{deny:['.env','.env.*','*.{crt,pem}','**/.git/**','**/*.sqlite*','**/*.db','**/*.db-wal','**/*.db-shm','**/data/**','**/server/**','**/db/**']}},
    plugins:[
      react(),
      {name:'unimate-local-api',
        configureServer(server){const api=makeApi();server.middlewares.use('/api',api.handle);server.httpServer?.once('close',api.close);},
        configurePreviewServer(server){const api=makeApi();server.middlewares.use('/api',api.handle);server.httpServer.once('close',api.close);},
      },
    ],
  };
});
