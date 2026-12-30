import { defineConfig,loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { createApi } from './server/api.mjs';
import { createAiService } from './server/ai.mjs';

export default defineConfig(({mode})=>{
  const env=loadEnv(mode,process.cwd(),'OPENAI_');
  const makeApi=()=>createApi(undefined,{ai:createAiService({
    apiKey:process.env.OPENAI_API_KEY??env.OPENAI_API_KEY,
    model:process.env.OPENAI_MODEL||env.OPENAI_MODEL||'gpt-5.4-mini',
    disabled:process.env.UNIMATE_AI_DISABLED==='1',
  })});
  return {
    server:{fs:{deny:['.env','.env.*','*.{crt,pem}','**/.git/**','**/*.sqlite*','**/server/**']}},
    plugins:[
      react(),
      {name:'unimate-local-api',
        configureServer(server){const api=makeApi();server.middlewares.use('/api',api.handle);server.httpServer?.once('close',api.close);},
        configurePreviewServer(server){const api=makeApi();server.middlewares.use('/api',api.handle);server.httpServer.once('close',api.close);},
      },
    ],
  };
});
