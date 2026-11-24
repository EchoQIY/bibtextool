import { Button, Card, Empty, Spin, Table, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useSearchStore } from '../store/searchStore';
import { useListStore } from '../store/listStore';
import type { Publication } from '../types';

const { Text } = Typography;

export default function ResultList() {
  const results = useSearchStore((s) => s.results);
  const total = useSearchStore((s) => s.total);
  const loading = useSearchStore((s) => s.loading);
  const error = useSearchStore((s) => s.error);
  const selectedKeys = useSearchStore((s) => s.selectedKeys);
  const setSelectedKeys = useSearchStore((s) => s.setSelectedKeys);
  const loadMore = useSearchStore((s) => s.loadMore);
  const addItems = useListStore((s) => s.addItems);

  const hasMore = results.length < total;

  const handleAdd = async () => {
    const selected = results.filter((r) => selectedKeys.includes(r.dblpKey));
    if (selected.length === 0) return;
    await addItems(selected);
    setSelectedKeys([]);
  };

  const columns: ColumnsType<Publication> = [
    {
      title: '标题',
      dataIndex: 'title',
      key: 'title',
      ellipsis: true,
      render: (t: string) => <Text>{t}</Text>,
    },
    {
      title: '作者',
      key: 'authors',
      width: 160,
      ellipsis: true,
      render: (_, r) =>
        r.authors.slice(0, 3).map((a) => a.name).join(', ') +
        (r.authors.length > 3 ? ' 等' : ''),
    },
    {
      title: '年份',
      dataIndex: 'year',
      key: 'year',
      width: 70,
    },
    {
      title: '来源',
      dataIndex: 'venue',
      key: 'venue',
      width: 180,
      ellipsis: true,
    },
  ];

  return (
    <Card
      title={`检索结果${total > 0 ? `（共 ${total} 条）` : ''}`}
      extra={
        <Button
          type="primary"
          size="small"
          disabled={selectedKeys.length === 0}
          onClick={handleAdd}
        >
          加入列表（{selectedKeys.length}）
        </Button>
      }
      style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
      styles={{ body: { flex: 1, overflow: 'auto', padding: 0 } }}
    >
      {error ? (
        <div style={{ padding: 24, color: '#ff4d4f' }}>{error}</div>
      ) : results.length === 0 ? (
        <Empty
          style={{ paddingTop: 48 }}
          description={loading ? '检索中...' : '输入关键词开始检索'}
        />
      ) : (
        <Spin spinning={loading}>
          <Table
            rowKey="dblpKey"
            columns={columns}
            dataSource={results}
            size="small"
            pagination={false}
            rowSelection={{
              selectedRowKeys: selectedKeys,
              onChange: (keys) => setSelectedKeys(keys as string[]),
            }}
            scroll={{ y: 'calc(100vh - 320px)' }}
          />
          {hasMore && (
            <div style={{ textAlign: 'center', padding: 12 }}>
              <Button size="small" loading={loading} onClick={loadMore}>
                加载更多
              </Button>
            </div>
          )}
        </Spin>
      )}
    </Card>
  );
}
