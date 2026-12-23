'use strict';
/** Runs the PDF steps in a process of their own, so the window stays responsive and a job can be stopped at any time. */
const { prepare, merge } = require('./pdftools');
const { setGermanLogs } = require('../shared/core');

process.parentPort.on('message', async ({ data }) => {
  const send = (type, value) => process.parentPort.postMessage({ id: data.id, type, value });
  const report = { page: (done, total) => send('page', [done, total]), warning: (m) => send('warning', m), info: (m) => send('info', m) };
  setGermanLogs(data.german);
  try {
    if (data.command === 'prepare') await prepare(data.input, data.output, data.meta, report);
    else await merge(data.sources, data.names, data.output, data.meta, report);
    send('done');
  } catch (e) { send('error', { message: e.message, stack: e.stack }); }
});
