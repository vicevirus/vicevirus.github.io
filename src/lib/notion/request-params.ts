import type { QueryDataSourceParameters } from '@notionhq/client'

export interface QueryDataSource {
  data_source_id: string
  filter?: QueryDataSourceParameters['filter']
  sorts?: QueryDataSourceParameters['sorts']
  page_size?: number
  start_cursor?: string
}

export interface RetrieveDatabase {
  database_id: string
}

export interface RetrieveBlock {
  block_id: string
}

export interface RetrieveBlockChildren {
  block_id: string
  page_size?: number
  start_cursor?: string
}

