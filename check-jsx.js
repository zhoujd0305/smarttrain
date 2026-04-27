import { readFileSync } from 'fs';

// Read the file
const content = readFileSync('/mnt/data/smarttrain-260122-v1.2/pages/AdminCenter.tsx', 'utf8');

// Remove comments and string literals to avoid false positives
const cleanContent = content
  .replace(/\/\*[\s\S]*?\*\//g, '') // Remove block comments
  .replace(/\/\/.*$/gm, '') // Remove line comments
  .replace(/(['"])((?:\\.|(?!\1)[^\\])*)\1/g, '""'); // Remove string literals

// Check JSX tags
const tags = [];
const tagRegex = /<\/?([a-zA-Z][a-zA-Z0-9]*)/g;
let match;

while ((match = tagRegex.exec(cleanContent)) !== null) {
  const tag = match[1];
  const isClosing = match[0].startsWith('</');
  
  if (isClosing) {
    if (tags.length === 0 || tags[tags.length - 1] !== tag) {
      console.log(`Error: Closing tag </${tag}> at position ${match.index} doesn't match the most recent opening tag <${tags[tags.length - 1] || 'none'}>`);
    } else {
      tags.pop();
    }
  } else {
    tags.push(tag);
  }
}

if (tags.length > 0) {
  console.log(`Error: Unclosed tags found: ${tags.join(', ')}`);
} else {
  console.log('All JSX tags are properly closed!');
}
