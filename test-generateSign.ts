import { generateSign } from './src/api/controllers/chat.ts';

async function testGenerateSign() {
  console.log('========== 开始测试 generateSign 函数 ==========');
  
  try {
    const result = await generateSign();
    
    console.log('\n========== 最终结果 ==========');
    console.log('timestamp:', result.timestamp);
    console.log('nonce:', result.nonce);
    console.log('sign:', result.sign);
    console.log('=====================================\n');
  } catch (error) {
    console.error('测试失败:', error);
  }
}

testGenerateSign();
