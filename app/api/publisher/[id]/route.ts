import { NextResponse } from 'next/server';
import {
  getPublisherProfile,
  getPublisherAssets,
  getPublisherAssetCount,
  getBulkProjects,
} from '@/lib/data';

export const runtime = 'edge';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) {
    return NextResponse.json({ success: false, error: '无效的发布者ID' }, { status: 400 });
  }

  try {
    const publisher = await getPublisherProfile(id);
    if (!publisher) {
      return NextResponse.json({ success: false, error: '发布者不存在或已停用' }, { status: 404 });
    }

    const [assets, totalAssets, bulkProjects] = await Promise.all([
      getPublisherAssets(publisher.id, 50, 0),
      getPublisherAssetCount(publisher.id),
      getBulkProjects({ status: 'approved', limit: 50 }).then((projects) =>
        projects.filter((project) => project.user_id === publisher.id)
      ),
    ]);

    return NextResponse.json({
      success: true,
      data: { publisher, assets, totalAssets, bulkProjects },
    });
  } catch (error) {
    console.error('Get publisher detail error:', error);
    return NextResponse.json({ success: false, error: '服务器错误' }, { status: 500 });
  }
}
