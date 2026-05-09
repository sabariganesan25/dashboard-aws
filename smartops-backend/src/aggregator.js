require('dotenv').config();
const { getIO } = require('./websocket');
const kubernetesCollector = require('./collectors/kubernetes');
const prometheusCollector = require('./collectors/prometheus');
const { startKafkaConsumer } = require('./collectors/kafka');
const cloudwatchCollector = require('./collectors/cloudwatch');

const healthStatus = {
  kubernetes: false,
  prometheus: false,
  kafka: false,
  cloudwatch: false,
  websocket: true
};

// Tracks previous prometheus login_requests_total to detect new logins
let lastLoginTotal = 0;

function startAggregation() {
  const io = getIO();
  const KAFKA_BROKER = process.env.KAFKA_BROKER || 'kafka.kafka.svc.cluster.local:9092';

  // === Kafka Consumer ===
  startKafkaConsumer(io, KAFKA_BROKER)
    .then(() => { 
      healthStatus.kafka = true; 
      console.log('[KAFKA] Connected to', KAFKA_BROKER);
    })
    .catch(err => {
      console.error('[KAFKA ERROR] Connection failed:', err.message);
      healthStatus.kafka = false;
    });

  // === Kubernetes + Prometheus every 3 seconds ===
  setInterval(async () => {
    let combinedTelemetry = { timestamp: Date.now() };

    // Kubernetes
    try {
      const kubernetesData = await kubernetesCollector.getClusterState();
      io.emit('cluster:update', kubernetesData);
      combinedTelemetry.cluster = kubernetesData;
      healthStatus.kubernetes = true;
    } catch (error) {
      console.error('[K8S ERROR]', error.message);
      healthStatus.kubernetes = false;
    }

    // Prometheus
    try {
      const prometheusData = await prometheusCollector.getMetrics();
      io.emit('metrics:update', prometheusData);
      combinedTelemetry.metrics = prometheusData;
      healthStatus.prometheus = true;

      // Unified Telemetry Emit
      combinedTelemetry.traffic = { rps: prometheusData.rps, activeUsers: prometheusData.activeUsers };
      io.emit('telemetry:update', combinedTelemetry);
      console.log('[ifw7fu] [SOCKET EVENT EMITTED] telemetry:update', { 
        rps: prometheusData.rps, 
        activeUsers: prometheusData.activeUsers 
      });
    } catch (error) {
      console.error('[PROMETHEUS ERROR]', error.message);
      healthStatus.prometheus = false;
    }

  }, 3000);

  // === CloudWatch Logs every 10 seconds ===
  setInterval(async () => {
    try {
      const logsArray = await cloudwatchCollector.getLogs();
      io.emit('logs:update', logsArray);
      healthStatus.cloudwatch = true;
    } catch (error) {
      console.error('[CLOUDWATCH ERROR]', error.message);
      healthStatus.cloudwatch = false;
    }
  }, 10000);

  // === Health broadcast every 5 seconds ===
  setInterval(() => {
    healthStatus.websocket = true;
    io.emit('health:status', healthStatus);
  }, 5000);

  console.log('[AGGREGATOR] Started all collection loops.');
}

module.exports = { startAggregation };
