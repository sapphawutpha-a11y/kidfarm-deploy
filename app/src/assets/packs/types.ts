export interface ArtEntry {
  w?: number;
  h?: number;
  src: string;
  frames?: number;
  trim?: boolean;
  [k: string]: unknown;
}

export type ArtPackMap = Record<string, ArtEntry>;

export interface LoadedArtPacks {
  pack: ArtPackMap;
  pack2: ArtPackMap;
  pack34: ArtPackMap;
  pack40: ArtPackMap;
  pack42: ArtPackMap;
  pack48: ArtPackMap;
  pack418: ArtPackMap;
  pack420: ArtPackMap;
  pack423: ArtPackMap;
}
