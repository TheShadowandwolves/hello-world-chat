import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import {developmentConfig} from './scripts/dev-config.mjs';
const development = developmentConfig();
export default defineConfig({plugins:[react()],server:{host:'127.0.0.1',port:development.uiPort,strictPort:true,proxy:{'/api':{target:development.apiOrigin,changeOrigin:true},'/media':{target:development.apiOrigin,changeOrigin:true}}},build:{outDir:'dist',emptyOutDir:true,sourcemap:false}});
