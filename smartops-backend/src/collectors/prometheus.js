const axios = require('axios');

const PROMETHEUS_URL = process.env.PROMETHEUS_URL || 'http://localhost:9090';

async function queryPrometheus(query) {
  const response = await axios.get(`${PROMETHEUS_URL}/api/v1/query`, {
    params: { query },
    timeout: 5000
  });
  if (response.data.status !== 'success') throw new Error(`Query failed: ${query}`);
  return response.data.data.result;
}

// Extract scalar value from result or return 0
function scalar(result) {
  if (!result || result.length === 0) return 0;
  const val = parseFloat(result[0].value[1]);
  return isNaN(val) ? 0 : val;
}

// Extract per-pod array from result
function perPod(result, labelKey = 'pod') {
  if (!result || result.length === 0) return [];
  return result.map(r => ({
    pod: r.metric[labelKey] || r.metric.instance || r.metric.route || 'unknown',
    value: parseFloat(r.value[1]) || 0
  })).filter(r => r.pod !== '');
}

// Extract per-route array
function perRoute(result) {
  if (!result || result.length === 0) return [];
  return result.map(r => ({
    route: r.metric.route || 'unknown',
    method: r.metric.method || 'GET',
    status: r.metric.status || r.metric.status_code || '',
    value: parseFloat(r.value[1]) || 0
  }));
}

async function getMetrics() {
  const queries = {
    // --- Real metrics from live aurcc-backend ---
    totalRequestsRate:        'rate(total_requests[1m])',
    loginRate:                'rate(login_requests_total[1m])',
    failedLoginRate:          'rate(failed_logins_total[1m])',
    activeUsers:              'active_sessions_total',

    // Request duration P95 latency (from live backend)
    p95Latency:               'histogram_quantile(0.95, sum(rate(request_duration_seconds_bucket[5m])) by (le))',
    
    // Error rate (4xx + 5xx) - using status label from live backend
    errorRate:                'sum(rate(total_requests{status=~"[45].."}[1m]))',
    
    // Per-route breakdown
    requestsByRoute:          'sum(rate(total_requests[1m])) by (route, method, status)',

    // --- Node-level metrics from kube-state-metrics & node-exporter ---
    nodeCpuUsage:             '1 - avg(rate(node_cpu_seconds_total{mode="idle"}[1m])) by (instance)',
    nodeMemoryUsage:          '1 - (node_memory_MemAvailable_bytes / node_memory_MemTotal_bytes)',
    podRestarts:              'sum(kube_pod_container_status_restarts_total) by (pod)',
    networkReceive:           'sum(rate(container_network_receive_bytes_total[1m])) by (pod)',
    networkTransmit:          'sum(rate(container_network_transmit_bytes_total[1m])) by (pod)',
  };

  const results = {};
  const errors = {};

  await Promise.all(
    Object.entries(queries).map(async ([key, query]) => {
      try {
        const res = await queryPrometheus(query);
        results[key] = res;
        // Detailed logging for traffic metrics to verify REAL data
        if (['totalRequestsRate', 'activeUsers', 'loginRate'].includes(key)) {
          console.log(`[PROM RESPONSE] ${key}:`, res.length > 0 ? res[0].value[1] : '0');
        }
      } catch (e) {
        errors[key] = e.message;
        results[key] = [];
      }
    })
  );

  if (Object.keys(errors).length > 0) {
    const failedKeys = Object.keys(errors);
    console.warn(`[PROMETHEUS] ${failedKeys.length} queries failed:`);
    failedKeys.forEach(k => console.warn(`  - ${k}: ${errors[k]}`));
  }

  return {
    // Traffic metrics
    rps: scalar(results.totalRequestsRate),
    loginRate: scalar(results.loginRate),
    resultRate: 0, 
    failedLoginRate: scalar(results.failedLoginRate),
    activeUsers: scalar(results.activeUsers),

    // Latency & errors
    p95Latency: scalar(results.p95Latency),
    errorRate: scalar(results.errorRate),

    // Per-route breakdown
    requestsByRoute: perRoute(results.requestsByRoute),

    // Node metrics
    nodeCpu: perPod(results.nodeCpuUsage, 'instance'),
    nodeMemory: perPod(results.nodeMemoryUsage, 'instance'),

    // Pod metrics
    podRestarts: perPod(results.podRestarts),

    // Network
    networkReceive: perPod(results.networkReceive),
    networkTransmit: perPod(results.networkTransmit),

    // Timestamp for freshness check
    timestamp: Date.now()
  };
}

module.exports = { getMetrics };
