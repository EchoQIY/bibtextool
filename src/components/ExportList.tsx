import { Button, Card, Empty, List, Popconfirm, Typography } from 'antd';
import { DeleteOutlined } from '@ant-design/icons';
import { useListStore } from '../store/listStore';
import { useSettingStore } from '../store/settingStore';
import { mergeBibtex } from '../services/bibtexGenerator';

const { Text } = Typography;

export default function ExportList() {
  const items = useListStore((s) => s.items);
  const removeItem = useListStore((s) => s.removeItem);
  const clear = useListStore((s) => s.clear);
  const settings = useSettingStore((s) => s.settings);

  const copySingle = (dblpKey: string) => {
    const pub = items.find((p) => p.dblpKey === dblpKey);
    if (!pub) return;
    const { bibtex } = mergeBibtex(
      [pub],
      settings.citationKeyRule,
      settings.exportFields,
    );
    navigator.clipboard.writeText(bibtex);
  };

  return (
    <Card
      title={`待导出列表（${items.length}）`}
      extra={
        items.length > 0 ? (
          <Popconfirm
            title="确认清空列表？"
            onConfirm={clear}
            okText="清空"
            cancelText="取消"
          >
            <Button size="small" danger>
              清空
            </Button>
          </Popconfirm>
        ) : null
      }
      style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
      styles={{ body: { flex: 1, overflow: 'auto' } }}
    >
      {items.length === 0 ? (
        <Empty description="从检索结果中「加入列表」" style={{ paddingTop: 48 }} />
      ) : (
        <List
          size="small"
          dataSource={items}
          renderItem={(item) => (
            <List.Item
              actions={[
                <Button
                  key="copy"
                  type="link"
                  size="small"
                  onClick={() => copySingle(item.dblpKey)}
                >
                  复制 BibTeX
                </Button>,
                <Button
                  key="del"
                  type="text"
                  size="small"
                  danger
                  icon={<DeleteOutlined />}
                  onClick={() => removeItem(item.dblpKey)}
                />,
              ]}
            >
              <List.Item.Meta
                title={<Text>{item.title}</Text>}
                description={`${item.authors[0]?.name ?? '未知'} · ${item.year} · ${item.venue}`}
              />
            </List.Item>
          )}
        />
      )}
    </Card>
  );
}
