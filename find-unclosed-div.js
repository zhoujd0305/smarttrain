import fs from 'fs/promises';

async function main() {
  const content = await fs.readFile('pages/AdminCenter.tsx', 'utf8');
  const lines = content.split('\n');

  let divCount = 0;
  let lineNumber = 0;

  for (const line of lines) {
    lineNumber++;
    
    // Count opening div tags
    const openMatches = line.match(/<div[^>]*>/g);
    if (openMatches) {
      divCount += openMatches.length;
    }
    
    // Count closing div tags
    const closeMatches = line.match(/<\/div>/g);
    if (closeMatches) {
      divCount -= closeMatches.length;
    }
    
    // Check if we have more closing tags than opening tags
    if (divCount < 0) {
      console.log(`Error: More closing div tags than opening tags at line ${lineNumber}`);
      console.log(`Line content: ${line.trim()}`);
      process.exit(1);
    }
  }

  console.log(`Final div count: ${divCount}`);
  if (divCount > 0) {
    console.log(`Error: ${divCount} unclosed div tags`);
    console.log('Checking from the end of the file...');
    
    // Now check from the end to find where the count first becomes positive
    let reverseDivCount = 0;
    let reverseLineNumber = lines.length;
    
    for (let i = lines.length - 1; i >= 0; i--) {
      const line = lines[i];
      reverseLineNumber = i + 1;
      
      // Count closing div tags first
      const closeMatches = line.match(/<\/div>/g);
      if (closeMatches) {
        reverseDivCount += closeMatches.length;
      }
      
      // Count opening div tags
      const openMatches = line.match(/<div[^>]*>/g);
      if (openMatches) {
        reverseDivCount -= openMatches.length;
      }
      
      if (reverseDivCount > 0) {
        console.log(`Possible unclosed div tag around line ${reverseLineNumber}`);
        console.log(`Line content: ${line.trim()}`);
        break;
      }
    }
  } else if (divCount === 0) {
    console.log('All div tags are properly closed');
  }
}

main();
