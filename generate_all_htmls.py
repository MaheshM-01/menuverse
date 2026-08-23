import os

def gen_html(md_path, html_path, title):
    if not os.path.exists(md_path):
        print(f"SKIP: {md_path} not found")
        return
    with open(md_path, 'r', encoding='utf-8') as f:
        md_content = f.read()
    md_escaped = md_content.replace('`', '\\`').replace('<', '&lt;').replace('>', '&gt;')
    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>{title}</title>
    <style>
        body {{ font-family: 'Segoe UI', Roboto, sans-serif; line-height: 1.7; color: #333; max-width: 900px; margin: 0 auto; padding: 40px; background: #f9f9f9; }}
        .container {{ background: #fff; padding: 40px; border-radius: 8px; box-shadow: 0 4px 6px rgba(0,0,0,0.1); }}
        pre {{ background: #1e1e2e; color: #cdd6f4; padding: 18px; border-radius: 8px; overflow-x: auto; font-family: 'Cascadia Code', Consolas, monospace; font-size: 13px; }}
        code {{ font-family: 'Cascadia Code', Consolas, monospace; background: #f0f0f0; padding: 2px 6px; border-radius: 4px; font-size: 13px; }}
        pre code {{ background: none; padding: 0; color: inherit; }}
        h1 {{ color: #1a1a2e; border-bottom: 3px solid #e94560; padding-bottom: 10px; }}
        h2 {{ color: #16213e; border-bottom: 2px solid #0f3460; padding-bottom: 8px; margin-top: 2em; }}
        h3 {{ color: #533483; margin-top: 1.5em; }}
        .mermaid {{ display: flex; justify-content: center; margin: 2rem 0; background: #fafafa; padding: 20px; border-radius: 8px; }}
        table {{ width: 100%; border-collapse: collapse; margin: 1em 0; }}
        th {{ background: #1a1a2e; color: white; padding: 12px; text-align: left; }}
        td {{ border: 1px solid #ddd; padding: 10px; }}
        tr:nth-child(even) {{ background: #f8f8f8; }}
        blockquote {{ border-left: 4px solid #e94560; margin: 1.5em 0; padding: 1em 1.5em; background: #fff5f5; border-radius: 0 8px 8px 0; }}
        hr {{ border: none; border-top: 2px solid #eee; margin: 2em 0; }}
    </style>
    <script src="https://cdn.jsdelivr.net/npm/marked/marked.min.js"></script>
</head>
<body>
    <div class="container" id="content">Loading...</div>
    <script type="text/plain" id="raw-md">{md_escaped}</script>
    <script type="module">
        import mermaid from 'https://cdn.jsdelivr.net/npm/mermaid@10/dist/mermaid.esm.min.mjs';
        mermaid.initialize({{ startOnLoad: false, theme: 'default' }});
        window.onload = async function() {{
            const raw = document.getElementById('raw-md').textContent;
            const renderer = new marked.Renderer();
            renderer.code = function(code, lang) {{
                if (lang === 'mermaid') return '<div class="mermaid">' + code + '</div>';
                return '<pre><code>' + code + '</code></pre>';
            }};
            document.getElementById('content').innerHTML = marked.parse(raw, {{ renderer: renderer }});
            await mermaid.run({{ querySelector: '.mermaid' }});
        }}
    </script>
</body>
</html>"""
    with open(html_path, 'w', encoding='utf-8') as f:
        f.write(html)
    print(f"OK: {html_path}")

base = r'c:\--------projects------\New folder\plan'
gen_html(os.path.join(base, 'db_schema_plan.md'), os.path.join(base, 'db_schema_plan.html'), 'Phase 1: Database Schema Plan')
gen_html(os.path.join(base, 'frontend_architecture_plan.md'), os.path.join(base, 'frontend_architecture_plan.html'), 'Phase 2: Frontend Architecture Plan')
gen_html(os.path.join(base, 'backend_architecture_plan.md'), os.path.join(base, 'backend_architecture_plan.html'), 'Phase 3: Backend Architecture Plan')
gen_html(os.path.join(base, 'ai_ml_architecture_plan.md'), os.path.join(base, 'ai_ml_architecture_plan.html'), 'Phase 4: AI/ML Architecture Plan')
gen_html(os.path.join(base, 'devops_deployment_plan.md'), os.path.join(base, 'devops_deployment_plan.html'), 'Phase 5: DevOps Deployment Plan')
gen_html(os.path.join(base, 'dashboard_management.md'), os.path.join(base, 'dashboard_management.html'), 'Professional Management Dashboard Implementation Plan')
print("ALL DONE!")
