// 全部类型定义

export type PublicationType =
  | 'article'
  | 'inproceedings'
  | 'incollection'
  | 'phdthesis'
  | 'mastersthesis'
  | 'book'
  | 'proceedings'
  | 'techreport'
  | 'informal';

export interface Author {
  name: string;
  pid?: string;
}

export interface Publication {
  dblpKey: string;
  title: string;
  authors: Author[];
  year: number;
  venue: string;
  type: PublicationType;
  volume?: string;
  number?: string;
  pages?: string;
  publisher?: string;
  doi?: string;
  ee?: string;
  url?: string;
  bibtex?: string;
}

// DBLP 搜索 API（JSON）响应结构
export interface DblpSearchResponse {
  result: {
    query: string;
    hits: {
      '@total': string;
      '@sent': string;
      hit?: Array<{
        '@id': string;
        info: {
          key: string;
          title: string;
          authors?: { author: string | string[] };
          year?: string;
          venue?: string;
          volume?: string;
          number?: string;
          pages?: string;
          publisher?: string;
          doi?: string;
          ee?: string;
          url?: string;
          type?: string;
        };
      }>;
    };
  };
}

// 引用键命名规则
export type CitationKeyRule =
  | 'dblpKey'
  | 'authorYear'
  | 'authorTitleYear';

// 导出字段控制：true 表示导出，false 表示过滤掉
export interface ExportFieldConfig {
  url: boolean;
  doi: boolean;
  publisher: boolean;
  isbn: boolean;
  issn: boolean;
  pages: boolean;
  volume: boolean;
  number: boolean;
  month: boolean;
  note: boolean;
  editor: boolean;
  series: boolean;
  address: boolean;
  chapter: boolean;
  biburl: boolean;
  bibsource: boolean;
  [key: string]: boolean;
}

export interface Settings {
  citationKeyRule: CitationKeyRule;
  searchPageSize: number;
  exportFields: ExportFieldConfig;
}

// 默认导出字段配置（全导出）
export const DEFAULT_EXPORT_FIELDS: ExportFieldConfig = {
  url: true,
  doi: true,
  publisher: true,
  isbn: true,
  issn: true,
  pages: true,
  volume: true,
  number: true,
  month: true,
  note: true,
  editor: true,
  series: true,
  address: true,
  chapter: true,
  biburl: true,
  bibsource: true,
};

export const DEFAULT_SETTINGS: Settings = {
  citationKeyRule: 'dblpKey',
  searchPageSize: 30,
  exportFields: { ...DEFAULT_EXPORT_FIELDS },
};
