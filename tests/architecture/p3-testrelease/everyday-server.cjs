'use strict';
// Manual candidate entry point only; never used by existing P3 deployment.
const {createServer,authAdapter}=require('./server.cjs');
const {release}=require('./everyday-runtime.cjs');
if(require.main===module){
 if(process.env.P3_TEST_PROJECT!=='sixegwjzwzhxdlalqtno'||process.env.P3_EVERYDAY_ENABLED!=='explicit-synthetic-test')throw Error('separate P3 test release required');
 const server=createServer({auth:authAdapter(process.env.P3_TEST_PUBLISHABLE_KEY),everyday:release()});
 server.requestTimeout=15000;
 server.listen(Number(process.env.PORT)||10000,'0.0.0.0');
}
