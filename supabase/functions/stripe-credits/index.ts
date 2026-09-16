import Stripe from 'npm:stripe@22.6.2';
import {handleCreditEvent} from './credit-webhook.js';
const stripe=new Stripe('sk_test_signature_validation_only',{httpClient:Stripe.createFetchHttpClient()});
async function rpc(name:string,args:unknown={}){
 const secret=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
 const response=await fetch(Deno.env.get('SUPABASE_URL')+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:secret,authorization:'Bearer '+secret,'content-type':'application/json'},body:JSON.stringify(args)});
 if(!response.ok)throw Error('Database operation failed');return response.json();
}
Deno.serve(async request=>{
 if(request.method!=='POST')return new Response('Method not allowed',{status:405});
 if(!request.headers.get('stripe-signature'))return new Response('Signature required',{status:400});
 const body=await request.text();if(body.length>1000000)return new Response('Too large',{status:413});
 let config,event;
 try{config=await rpc('stripe_credit_webhook_configuration');if(!config?.secret)throw Error();}catch{return new Response('Not configured',{status:503});}
 try{event=await stripe.webhooks.constructEventAsync(body,request.headers.get('stripe-signature')!,config.secret,undefined,Stripe.createSubtleCryptoProvider());}catch{return new Response('Invalid signature',{status:400});}
 if(event.livemode!==config.livemode)return new Response('Wrong mode',{status:400});
 try{await handleCreditEvent(event,rpc);return Response.json({received:true});}catch{return new Response('Event not processed; retry required',{status:500});}
});
