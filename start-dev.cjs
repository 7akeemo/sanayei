const { MongoMemoryServer } = require('mongodb-memory-server')
;(async () => {
  const m = await MongoMemoryServer.create()
  process.env.MONGO_URI = m.getUri()
  process.env.NODE_ENV = 'development'
  process.env.DEMO_OTP = 'on'
  require('./server/server.js')
})().catch(e => { console.error('ERR', e); process.exit(1) })
