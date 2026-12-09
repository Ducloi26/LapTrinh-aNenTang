export type YouTubeItem = { title: string; id: string; genres?: string[] };

type TrendGroup = {
  title: string;
  kind: 'video' | 'playlist';
  items: YouTubeItem[];
};

export const youtubeTrends: TrendGroup[] = [
  {
    title: 'TikTok Việt Nam', kind: 'video',
    items: [
      { title: 'Như Một Người Rưng · OSAD, Hà An Huy', id: 'hGu7BVQy5G0', genres: ['rap'] },
      { title: 'Ordinary · Alex Warren', id: 'u2ah9tWTkmk', genres: ['pop', 'ballad'] },
      { title: 'Coming Up Roses · Harry Styles', id: 'M4qX5wzx-wY' },
      { title: 'Until I Found You · Stephen Sanchez', id: 'GxldQ9eX2wo', genres: ['pop', 'ballad'] },
      { title: 'Vì Anh Đâu Có Biết · Madihu, Vũ.', id: '02ODKglDVQs', genres: ['pop'] },
      { title: 'Cưới Hông Chốt Nha · Út Nhị, Đỗ Thành Duy', id: 'w_kgRzsEXeM' },
    ],
  },
  {
    title: 'Nhạc Việt', kind: 'playlist',
    items: [
      { title: 'Top bài hát Việt Nam', id: 'PL4fGSI1pDJn4bRKr6tjRWaGlqRg_zY_is' },
      { title: 'Nhạc YouTube Shorts Việt Nam', id: 'PL4fGSI1pDJn5ZX1xC8VHIeVzpIZg6lBpa' },
      { title: 'Top MV Việt Nam hôm nay', id: 'PL4fGSI1pDJn57DkisEwlIpcs9FAt5yudJ' },
      { title: 'Remix TikTok · Orinn', id: 'PLbnOcTug_qTxsHHXtHQ7K9_TwBFm2CQAR' },
      { title: 'Remix TikTok · H2O', id: 'PLPE1N_PxGgNYjnfLh3rTqMaor_upI9yBV' },
    ],
  },
  {
    title: 'Âu Mỹ và toàn cầu', kind: 'playlist',
    items: [
      { title: 'Top bài hát toàn cầu', id: 'PL4fGSI1pDJn6puJdseH2Rt9sMvt9E2M4i' },
      { title: 'Top bài hát Anh', id: 'PL4fGSI1pDJn6_f5P3MnzXg9l3GDfnSlXa' },
      { title: 'Top bài hát Canada', id: 'PL4fGSI1pDJn57Q7WbODbmXjyjgXi0BTyD' },
      { title: 'Top bài hát Úc', id: 'PL4fGSI1pDJn7xvYy-bP6UFeG5tITQgScd' },
      { title: 'Top Pop Mỹ', id: 'PL4fGSI1pDJn77aK7sAW2AT0oOzo5inWY8', genres: ['pop'] },
      { title: 'Top Rock Mỹ', id: 'PL4fGSI1pDJn5LOptOQixqnzXNGjNXAgYY', genres: ['rock'] },
    ],
  },
  {
    title: 'Châu Á', kind: 'playlist',
    items: [
      { title: 'Top bài hát Hàn Quốc', id: 'PL4fGSI1pDJn6jXS_Tv_N9B8Z0HTRVJE0m' },
      { title: 'Top bài hát Thái Lan', id: 'PL4fGSI1pDJn5gHpWhR17s41BbppFJFf08' },
      { title: 'Top bài hát Philippines', id: 'PL4fGSI1pDJn4TGgtEDLeFOonvba_jrsdc' },
      { title: 'Top bài hát Singapore', id: 'PL4fGSI1pDJn4o2QztY4I1iUtmlVWVp8Ta' },
      { title: 'Top bài hát Indonesia', id: 'PL4fGSI1pDJn5ObxTlEPlkkornHXUiKX1z' },
    ],
  },
];
