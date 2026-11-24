import { useEffect } from 'react';
import { Alert, Typography } from 'antd';
import { useMetaStore } from '../store/metaStore';

const { Text } = Typography;

/**
 * 数据状态横幅：显示当前 DBLP 数据版本，并在数据过期时提醒更新。
 */
export default function DataStatusBanner() {
  const meta = useMetaStore((s) => s.meta);
  const fetchMeta = useMetaStore((s) => s.fetchMeta);

  useEffect(() => {
    fetchMeta();
    // 每 60 秒刷新一次（后端启动/数据文件更换后可及时反映）
    const timer = setInterval(fetchMeta, 60_000);
    return () => clearInterval(timer);
  }, [fetchMeta]);

  if (!meta) return null;

  // 数据源未就绪
  if (!meta.indexReady) {
    return (
      <Alert
        type="warning"
        showIcon
        style={{ marginBottom: 12 }}
        message="DBLP 数据尚未加载"
        description={
          <>
            请下载 <Text code>dblp.xml.gz</Text>（约 1.1GB）或已有的{' '}
            <Text code>dblp_index.db</Text> 放入数据目录后重启应用：
            {meta.dataDir ? (
              <div style={{ marginTop: 4 }}>
                数据目录：<Text code copyable>{meta.dataDir}</Text>
              </div>
            ) : null}
            下载地址：
            <Text copyable>https://dblp.uni-trier.de/xml/dblp.xml.gz</Text>
          </>
        }
      />
    );
  }

  // 数据过期提醒（默认超过 7 天视为过期，可按需调整）
  const stale = meta.staleDays !== null && meta.staleDays > 7;
  return (
    <Alert
      type={stale ? 'warning' : 'success'}
      showIcon
      style={{ marginBottom: 12 }}
      message={
        <>
          数据版本：{meta.snapshotDate ?? '未知'}（共 {meta.total.toLocaleString()}{' '}
          条记录）
          {stale && (
            <Text type="warning" style={{ marginLeft: 12 }}>
              数据已 {meta.staleDays} 天未更新，建议下载最新快照
            </Text>
          )}
        </>
      }
      description={
        stale ? (
          <>
            请用浏览器下载最新数据后覆盖数据目录中的{' '}
            <Text code>dblp.xml.gz</Text> 并重启应用：
            {meta.dataDir ? (
              <div style={{ marginTop: 4 }}>
                数据目录：<Text code copyable>{meta.dataDir}</Text>
              </div>
            ) : null}
            <Text copyable>https://dblp.uni-trier.de/xml/dblp.xml.gz</Text>
          </>
        ) : undefined
      }
    />
  );
}
