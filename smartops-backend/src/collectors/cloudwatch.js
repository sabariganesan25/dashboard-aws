const { CloudWatchLogsClient, FilterLogEventsCommand, DescribeLogGroupsCommand } = require('@aws-sdk/client-cloudwatch-logs');

const client = new CloudWatchLogsClient({
  region: process.env.AWS_REGION || 'ap-south-1',
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY
  }
});

// Discovered log groups from AWS: /smartops/application, /smartops/errors
const LOG_GROUPS = (process.env.CLOUDWATCH_LOG_GROUP || '/smartops/application')
  .split(',')
  .map(g => g.trim());

// Also try to pull from the errors group
const ALL_LOG_GROUPS = [...new Set([...LOG_GROUPS, '/smartops/errors', '/smartops/application'])];

let lastFetchTime = Date.now() - 5 * 60 * 1000; // Start with last 5 min on first fetch

async function fetchGroupLogs(logGroupName, startTime) {
  try {
    const command = new FilterLogEventsCommand({
      logGroupName,
      startTime,
      limit: 100,
      interleaved: true
    });
    const response = await client.send(command);
    const events = response.events || [];
    console.log('[CLOUDWATCH EVENTS]', events.length);
    
    return events.map(event => {
      const msg = event.message || '';
      let severity = 'INFO';
      const upper = msg.toUpperCase();
      if (upper.includes('ERROR') || upper.includes('ERR') || upper.includes('EXCEPTION') || upper.includes('FAIL')) severity = 'ERROR';
      else if (upper.includes('WARN') || upper.includes('WARNING')) severity = 'WARN';
      else if (upper.includes('DEBUG') || upper.includes('TRACE')) severity = 'DEBUG';

      return {
        timestamp: new Date(event.timestamp).toISOString(),
        message: msg.trim(),
        logStreamName: event.logStreamName,
        logGroup: logGroupName,
        severity,
        eventId: event.eventId
      };
    });
  } catch (err) {
    if (!err.message.includes('does not exist')) {
      console.error(`[CLOUDWATCH] Error from ${logGroupName}:`, err.message);
    }
    return [];
  }
}

async function getLogs() {
  const startTime = lastFetchTime;
  lastFetchTime = Date.now() - 2000; // Overlap by 2s to avoid gaps

  const allResults = await Promise.all(
    ALL_LOG_GROUPS.map(group => fetchGroupLogs(group, startTime))
  );

  const combined = allResults.flat();
  // Sort by timestamp ascending
  combined.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

  if (combined.length > 0) {
    console.log(`[CLOUDWATCH] Fetched ${combined.length} log events from ${ALL_LOG_GROUPS.join(', ')}`);
  }

  return combined;
}

module.exports = { getLogs };
