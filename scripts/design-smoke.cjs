const {chromium} = require(process.env.RUNNER_TEMP + '/node_modules/playwright-core');
(async () => {
 const b=await chromium.launch({channel:"chrome",headless:true});
 try {
 for(const width of [320,390,1280]){
 const page=await b.newPage({viewport:{width,height:860},reducedMotion:'reduce'});
 const errors=[];
 page.on("pageerror",e=>errors.push(e.message.slice(0,120)));
 await page.route("**/*",route=>route.request().url().startsWith("http://127.0.0.1:4173/")?route.continue():route.abort());
 for(const route of ["/","/colleges","/login","/signup","/circle","/college-reviews","/events","/pulse","/crew","/explore/acharya-narendra-dev-college","/opportunities/competitions","/privacy","/terms"]) {
   await page.goto("http://127.0.0.1:4173"+route,{waitUntil:"load"});
   await page.waitForTimeout(400);
   let data=await page.evaluate(()=>{
     const box=n=>n.getBoundingClientRect();
     const small=Array.from(document.querySelectorAll("main p,main blockquote")).filter(t=>box(t).width && t.textContent.length>48 && parseFloat(getComputedStyle(t).fontSize)<16).slice(0,3).map(t=>t.className.slice(0,44)+" "+getComputedStyle(t).fontSize);
     return {width:document.documentElement.scrollWidth,heading:document.querySelector("h1,h2")?.textContent?.slice(0,45),small,topics:document.querySelectorAll('.topic-links a').length}
   });
   console.log("SIZE",width,route,JSON.stringify(data));
 }
 console.log("BROWSER_ERRORS",width,JSON.stringify(errors));await page.close();
 }
 } finally {await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
