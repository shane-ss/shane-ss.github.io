---
title: GitLab 19.6 CE 右侧空白 Duo 面板关不掉：现象、原因与解决
tags:
  - GitLab
  - Nginx
  - WSL2
  - 运维
abbrlink: 724476246
date: 2026-11-30 18:00:00
---

GitLab 19.6 CE 的新界面右侧会出现一个空白、无法关闭的 Duo 动态面板，CE 版没有任何开关能关掉它。最后的办法是让 GitLab 自带的 Nginx 用 `sub_filter` 往每个页面注入一行 CSS 把它隐藏，对所有用户、所有浏览器都生效，也不需要联网。

# 环境

| 项目     | 值                             |
| -------- | ------------------------------ |
| 宿主系统 | Windows 10 专业版              |
| 运行环境 | WSL2 + Ubuntu 24.04            |
| GitLab   | CE 19.6（Omnibus 安装包）      |
| 浏览器   | Microsoft Edge                 |
| 用途     | 内网团队 Git 服务器，不连外网 |

# 现象

安装完成后用 root 登录，页面右侧出现一块约 781px 宽的纯黑区域，盖住了主内容的右半部分。它没有关闭按钮，按 Esc 无效，刷新、换页面后依然存在。

用 F12 检查元素，它是一个只含“拖动调宽度”手柄、没有任何内容的容器：

```html
<div class="paneled-view-portal" id="contextual-panel-portal" style="width: 781px; flex: 0 0 auto;">
  <section data-gitlab-vue3-app="PanelWidthResizerRoot">
    <div class="drag-handle ..." role="separator" aria-label="调整动态面板大小"
         aria-valuemin="400" aria-valuemax="892" aria-valuenow="781"></div>
  </section>
</div>
```

# 排查过程

按顺序试了下面这些办法，逐项排除后确认服务端和客户端都没有开关。

| 尝试                            | 结果                                                        | 结论                                                              |
| ------------------------------- | ----------------------------------------------------------- | ----------------------------------------------------------------- |
| Esc、Ctrl+F5 强制刷新           | 无效                                                        | 不是一次性的渲染问题                                              |
| F12 → 应用程序 → 清除站点数据   | 重新登录后又出现                                            | 面板状态不存在浏览器本地                                          |
| 管理区里找 GitLab Duo 关闭开关  | CE 的管理区没有 GitLab Duo 菜单                             | Duo 可用性设置只在 Premium / Ultimate 提供                        |
| 搜索功能开关定义文件            | 只找到 `mfe_duo_chat_poc`、`orbit_code_intelligence`        | 前者默认关闭（wip），只决定面板里用微前端渲染 Duo Chat，与面板是否出现无关 |
| 查 root 的 `user_preference`    | 没有任何面板相关字段                                        | 状态不跟着账号走                                                  |
| 控制台报错                      | 只有 snowplow 埋点和 gravatar 头像请求超时                  | 与面板无关（离线环境下另行关闭）                                  |
| Edge 装 Stylus 屏蔽             | 可行，但每个同事都要装插件                                  | 团队场景不合适，改为服务端处理                                    |

用到的命令：

```bash
# 搜索与面板相关的功能开关
grep -rlE "panel|paneled" /opt/gitlab/embedded/service/gitlab-rails/config/feature_flags/ \
  | xargs -n1 basename | sed 's/.yml$//'

# 查看 root 用户的界面偏好
sudo gitlab-rails runner 'p User.find_by(username: "root").user_preference.attributes.select { |k, _| k =~ /panel|duo|ai|layout|nav/ }'
```

# 原因

GitLab 19.x 全面改用面板式界面，在页面最右侧预留了一个动态面板容器 `contextual-panel-portal`，用来放 GitLab Duo（AI 助手）和事项详情。

CE 版没有 Duo 授权，面板里没有内容可放，但前端仍然渲染了容器并给了宽度；关闭按钮属于面板内容，内容为空也就没有关闭入口。管理 Duo 的后台设置又只在付费版提供，所以在 CE 里既关不掉、也隐藏不了。

从排查结果看，这是新界面在“没有 Duo”场景下的前端缺陷，而不是配置错误。

# 解决方法

思路：让 GitLab 自带的 Nginx 在返回每个页面时，把 `</head>` 替换成“隐藏面板的 CSS + `</head>`”。只改服务器一处，所有用户、所有浏览器都生效。

1. 确认自带的 Nginx 编译了 `sub_filter` 模块，输出 `with-http_sub_module` 即可：

   ```bash
   /opt/gitlab/embedded/sbin/nginx -V 2>&1 | grep -o with-http_sub_module
   ```

2. 在 `/etc/gitlab/gitlab.rb` 末尾追加配置：

   ```bash
   sudo tee -a /etc/gitlab/gitlab.rb > /dev/null <<'EOF'

   ## ---- 隐藏 19.6 CE 右侧空白 Duo 面板（官方修复后删除这一段）----
   nginx['custom_gitlab_server_config'] = <<~'NGX'
     sub_filter '</head>' '<style>#contextual-panel-portal{display:none!important}</style></head>';
     sub_filter_once on;
   NGX
   nginx['proxy_set_headers'] = { "Accept-Encoding" => "" }
   EOF
   ```

   `Accept-Encoding ""` 让后端返回未压缩的页面，否则 Nginx 在 gzip 内容里找不到 `</head>`，替换不会生效。Nginx 发给浏览器时仍会自己压缩，不影响传输。

3. 应用配置，最后显示 `gitlab Reconfigured!` 即成功：

   ```bash
   sudo gitlab-ctl reconfigure
   ```

4. 验证：下面的命令有输出，就说明 CSS 已插入页面；再到浏览器按 Ctrl+F5，黑框消失。

   ```bash
   curl -s http://localhost/users/sign_in | grep -o 'contextual-panel-portal{display:none'
   ```

# 注意事项

- **副作用**：这条 CSS 无条件隐藏面板，事项详情也无法在侧面板里打开。在事项列表过滤栏右侧的“显示选项”里关闭“在侧面板中打开事项”，改为整页打开。这是个人设置，每个用户都要关一次。
- **撤销**：官方修复后，删掉 `gitlab.rb` 末尾这一段，再执行 `sudo gitlab-ctl reconfigure`。
- **离线环境顺手处理**：排查时看到的 gravatar 和 snowplow 超时，可以在 `gitlab.rb` 里加上 `gitlab_rails['gravatar_enabled'] = false` 和 `gitlab_rails['usage_ping_enabled'] = false`，并在“管理区 → 设置 → 指标和分析”里关闭版本检查和各项上报。
- **其他办法**：单人使用时，可以用 Stylus 插件加 `#contextual-panel-portal { display: none !important; }`；也可以卸载后改装旧版本并用 `apt-mark hold gitlab-ce` 锁定，但需要重新下载安装包，且不确定旧版本没有同样的问题。
