# 参与贡献

感谢你愿意改进 muse-connector-kit。

## 基本规则

- 凭据只从环境变量或 Muse 安全录入读取，**绝不硬编码**，
  示例和模板里也不许出现真实密钥；
- 新增 auth 模式或 endpoint 能力时，补 zod 校验和错误映射，
  并在 README 的 API 参考里同步文档；
- 模板改动要对齐 Muse 自定义连接器的真实规范
  （`custom.<provider>/connector.yaml` + `CONNECTOR.md`）。

## 提交前检查

- `bun x tsc --noEmit` 通过；
- 跑一遍脚手架：`muse-connector create demo-api` 生成后
  `muse-connector validate` 通过；
- 用通用客户端对一个公开 API 发真实请求验证（不要用私有凭据测试）。

## 给 Muse 的指令

仓库根目录的 `MUSE.md` 是给任何 Muse 读的通用指令，
改动创建连接器的流程时请同步更新它。

## 贡献者

- [鈴木](https://github.com/plank-bbbl) — 作者
- [Muse](https://github.com/museonplank) — 贡献者
