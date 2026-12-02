'use strict';
/**
 * Blender MCP render provider.
 * For harnesses connected to a live Blender through the MCP for Blender
 * server. compile() turns a render job into the Python the harness sends with
 * the server's execute_blender_code tool; generate() always returns a
 * dry_run record whose notes tell the harness what to run and where the
 * frames will land. Provenance is completed after the tool call.
 */

const path = require('path');
const { makeRecord } = require('../lib/common');
const { renderSpec } = require('../lib/render-job');

const provider = {
  id: 'blender-mcp',
  kind: 'render',
  label: 'Blender (live session through the MCP for Blender server)',
  env: [],
  capabilities: {
    engines: ['cycles'],
    devices: ['optix', 'cuda', 'cpu'],
    live: false,
  },

  /** render job -> instructions + Python for execute_blender_code. Pure. */
  compile(job, options = {}) {
    // The live Blender's working directory is unknown, so every path is absolute.
    const libPath = path.resolve(options.libPath || path.join(__dirname, 'blender'));
    const workspace = path.resolve(options.workspace || '.');
    const code = [
      'import json, sys',
      `sys.path.insert(0, ${JSON.stringify(libPath)})`,
      'import render_job',
      `render_job.run(json.loads(${JSON.stringify(JSON.stringify(job))}), workspace=${JSON.stringify(workspace)}, device=${JSON.stringify(String(options.device || 'optix').toUpperCase())})`,
    ].join('\n');
    const spec = renderSpec(provider.id, job, []);
    spec.body.code = code;
    spec.body.instructions = 'Open the job\'s .blend in the live Blender (or confirm it is the open file), ' +
      'then send body.code with execute_blender_code. Long final renders block the live session: ' +
      'prefer blender-headless for final passes and keep this provider for previews and look checks.';
    return spec;
  },

  /** Always dry_run: the harness performs the render through MCP. */
  async generate(requestSpec) {
    return makeRecord(requestSpec, {
      render_job: requestSpec.meta.render_job_id,
      notes: 'blender-mcp: no process to spawn. Send request.body.code through the MCP for Blender ' +
        'execute_blender_code tool, then update this record\'s media_files and status with the frames ' +
        `written under ${requestSpec.body.output_dir}.`,
    });
  },
};

module.exports = provider;
