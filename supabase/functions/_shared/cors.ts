const ALLOWED_ORIGINS = ['http://localhost:5500','http://127.0.0.1:5500','https://clearedpath.co.uk','https://www.clearedpath.co.uk']
export function getCorsHeaders(o: string|null): Record<string,string> {
  const allowed = o && ALLOWED_ORIGINS.includes(o) ? o : 'https://clearedpath.co.uk'
  return {'Access-Control-Allow-Origin':allowed,'Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'POST, GET, OPTIONS','Access-Control-Allow-Credentials':'true'}
}
export function handleCors(req: Request): Response|null {
  if (req.method==='OPTIONS') return new Response('ok',{headers:getCorsHeaders(req.headers.get('origin'))})
  return null
}
export function jsonOk(data: Record<string,unknown>, origin: string|null=null): Response {
  return new Response(JSON.stringify({success:true,...data}),{status:200,headers:{...getCorsHeaders(origin),'Content-Type':'application/json'}})
}
export function jsonError(message: string, status=400, origin: string|null=null, extra: Record<string,unknown>={}): Response {
  return new Response(JSON.stringify({error:message,...extra}),{status,headers:{...getCorsHeaders(origin),'Content-Type':'application/json'}})
}
