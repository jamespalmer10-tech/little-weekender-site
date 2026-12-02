import { campaignFromMarkdownFile, transformLinkTree } from './externalLinks';

type HastNode = {
  type: string;
  tagName?: string;
  name?: string | null;
  value?: string;
  properties?: Record<string, unknown>;
  attributes?: Array<{
    type: string;
    name: string;
    value?: string | null | { type?: string; value?: string };
  }>;
  children?: HastNode[];
};

type RehypeFile = {
  path?: string;
  history?: string[];
};

/**
 * Rehype plugin for Markdown and MDX. Campaign comes from the file's route
 * (`src/pages/...`) or, for other files, from the filename slug.
 */
export function rehypeExternalLinks() {
  return (tree: HastNode, file: RehypeFile) => {
    const source = typeof file?.path === 'string' ? file.path : file?.history?.[0];
    transformLinkTree(tree, campaignFromMarkdownFile(source));
  };
}
