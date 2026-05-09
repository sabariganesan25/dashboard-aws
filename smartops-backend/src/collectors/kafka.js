const { Kafka } = require('kafkajs');

let kafkaConnected = false;

async function startKafkaConsumer(io, broker) {
  const kafka = new Kafka({
    clientId: 'smartops-consumer',
    brokers: [broker],
    connectionTimeout: 5000,
    requestTimeout: 10000,
  });

  const consumer = kafka.consumer({ groupId: 'smartops-consumer-v2' });

  await consumer.connect();
  kafkaConnected = true;
  console.log('[KAFKA CONSUMER] Connected to', broker);

  const topics = ['login-events', 'traffic-events', 'request-events', 'metrics-stream', 'scaling-stream'];
  for (const topic of topics) {
    try {
      await consumer.subscribe({ topic, fromBeginning: false });
      console.log(`[KAFKA] Subscribed to topic: ${topic}`);
    } catch (e) {
      console.warn(`[KAFKA] Topic ${topic} not found — skipping`);
    }
  }

  await consumer.run({
    eachMessage: async ({ topic, partition, message }) => {
      const value = message.value.toString();
      console.log(`[KAFKA RAW] Topic: ${topic}, Value: ${value}`);
      try {
        const parsedPayload = JSON.parse(value);
        console.log('[KAFKA EVENT RECEIVED]', { topic, partition, offset: message.offset });

        switch (topic) {
          case 'login-events':
            console.log('[ifw7fu] [SOCKET EVENT EMITTED] login:event', parsedPayload);
            io.emit('login:event', parsedPayload);
            break;
          case 'traffic-events':
            console.log('[ifw7fu] [SOCKET EVENT EMITTED] traffic:update', parsedPayload);
            io.emit('traffic:update', parsedPayload);
            break;
          case 'scaling-stream':
            console.log('[KAFKA EMIT] scaling:event', parsedPayload);
            io.emit('scaling:event', parsedPayload);
            break;
          default:
            break;
        }
      } catch (error) {
        console.error(`[KAFKA PARSE ERROR] Topic: ${topic}`, error.message);
      }
    }
  });
}

module.exports = { startKafkaConsumer };
