/** Derive support HTML from the exact deployed app templates; never duplicate
 * their markup or let their normal entrypoint boot before isolation. */
import {readFile,writeFile,mkdir} from 'node:fs/promises';
for(const [kind,source] of [['guardian','public/index.html'],['child','public/barn/index.html']]){
 const target='public/support-view/'+kind;
 let html=await readFile(source,'utf8');
 html=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<link\b[^>]*rel=["']manifest["'][^>]*>/gi,'');
 html=html.replace('</head>','<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer"><link rel="stylesheet" href="/support-view/frame.css"></head>');
 html=html.replace('</body>','<script type="module" src="/support-view/entry.mjs"></script></body>');
 await mkdir(target,{recursive:true});await writeFile(target+'/index.html',html);
}
