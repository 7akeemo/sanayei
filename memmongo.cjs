const fs=require('fs')
const { MongoMemoryServer } = require('mongodb-memory-server')
;(async()=>{
  const m = await MongoMemoryServer.create()
  fs.writeFileSync('/tmp/mongo.uri', m.getUri())
  console.log('URI', m.getUri())
  setInterval(()=>{}, 1<<30)
})().catch(e=>{console.error('ERR',e);process.exit(1)})
