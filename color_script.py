import os
import re

directory = "frontend/src"
color_pattern = re.compile(r'(#[0-9a-fA-F]{3,6}|rgba?\([^)]+\))')
unique_colors = set()

for root, _, files in os.walk(directory):
    for file in files:
        if file.endswith(".tsx") or file.endswith(".ts"):
            with open(os.path.join(root, file), 'r') as f:
                content = f.read()
                matches = color_pattern.findall(content)
                unique_colors.update(matches)

for color in sorted(unique_colors):
    print(color)
