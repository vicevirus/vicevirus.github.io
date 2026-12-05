const { execFile } = require('node:child_process');
const path = require('node:path');
const { promisify } = require('node:util');
const { Client, isFullDatabase, isFullPage } = require('@notionhq/client');
const cliProgress = require('cli-progress');
const { PromisePool } = require('@supercharge/promise-pool');

const notion = new Client({ auth: process.env.NOTION_API_SECRET });
const execFileAsync = promisify(execFile);

const getAllPages = async () => {
  const database = await notion.databases.retrieve({
    database_id: process.env.DATABASE_ID,
  });
  if (!isFullDatabase(database)) {
    throw new Error(`Cannot read Notion database ${process.env.DATABASE_ID}`);
  }
  // Existing blog databases have one data source; retain their original table.
  const dataSource = database.data_sources[0];
  if (!dataSource) {
    throw new Error(
      `Notion database ${process.env.DATABASE_ID} has no data sources`
    );
  }

  const params = {
    data_source_id: dataSource.id,
    filter: {
      and: [
        {
          property: 'Published',
          checkbox: {
            equals: true,
          },
        },
        {
          property: 'Date',
          date: {
            on_or_before: new Date().toISOString(),
          },
        },
      ],
    },
  };

  let results = [];
  while (true) {
    const res = await notion.dataSources.query(params);

    results = results.concat(res.results.filter(isFullPage));

    if (!res.has_more) {
      break;
    }

    params['start_cursor'] = res.next_cursor;
  }

  return results;
};

(async () => {
  const pages = await getAllPages();

  const concurrency = parseInt(process.env.CACHE_CONCURRENCY || '1', 10);

  const progressBar = new cliProgress.SingleBar(
    { stopOnComplete: true },
    cliProgress.Presets.shades_classic
  );
  progressBar.start(pages.length, 0);

  const { errors } = await PromisePool.withConcurrency(concurrency)
    .for(pages)
    .process(async (page) => {
      try {
        await execFileAsync(
          process.execPath,
          [path.join(__dirname, 'retrieve-block-children.cjs'), page.id],
          { timeout: 60000 }
        );
      } finally {
        progressBar.increment();
      }
    });
  if (errors.length > 0) {
    throw new AggregateError(errors, 'Could not cache all Notion pages');
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
