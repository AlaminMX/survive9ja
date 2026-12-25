import {test} from "node:test";
import {Readable} from "node:stream";
import assert from "node:assert/strict";
import handler from "../api/password-range.js";

async function call(prefix) {
  const req = Object.assign(Readable.from([prefix]), {method:"POST"});
  const res = {setHeader(){},status(n){this.code=n;return this;},end(body){this.body=body;}};
  await handler(req,res);
  return res;
}
test("rejects unexpected input without forwarding it", async t => {
  const fn=t.mock.method(globalThis,"fetch",()=>{throw Error();});
  for(const value of ["hello","111111","ABCD","ABC/F"]) assert.equal((await call(value)).code,400);
  assert.equal(fn.mock.callCount(),0);
});
test("only a short prefix goes to the padded range endpoint", async t=>{
  const data="F".repeat(35)+":10";
  const fn=t.mock.method(globalThis,"fetch",async()=>new Response(data));
  assert.equal((await call("00000")).body,data);
  const [url,options]=fn.mock.calls[0].arguments;
  assert.equal(url,"https://api.pwnedpasswords.com/range/00000");
  assert.equal(options.headers["Add-Padding"],"true");
  assert.equal(options.body,undefined);
});
test("fails safely on an upstream error or malformed response",async t=>{
  t.mock.method(globalThis,"fetch",async()=>new Response("<html>"));
  assert.equal((await call("AAAAA")).code,503);
});
