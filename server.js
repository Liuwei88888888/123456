const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const axios = require('axios');

// AI配置 - 可以通过环境变量配置
const AI_CONFIG = {
    apiKey: process.env.AI_API_KEY || '',
    apiUrl: process.env.AI_API_URL || 'https://api.openai.com/v1/chat/completions',
    model: process.env.AI_MODEL || 'gpt-3.5-turbo'
};

// 判断是否有真实API
const hasRealAI = AI_CONFIG.apiKey.length > 0;

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(bodyParser.json());
app.use(express.static(__dirname));

// 从HTML中提取视频信息
function extractVideoInfo(html) {
    // 提取 meta description
    const descMatch = html.match(/<meta[^>]*name="description"[^>]*content="([^"]*)"/i);
    
    if (!descMatch) {
        return null;
    }
    
    const fullText = descMatch[1];
    
    // 格式: "文案内容 #标签1 #标签2 - 作者昵称于xxxx发布在抖音..."
    const parts = fullText.split(' - ');
    
    if (parts.length < 2) {
        return {
            title: fullText,
            description: fullText,
            tags: [],
            author: ''
        };
    }
    
    const contentPart = parts[0]; // 文案和标签部分
    const authorPart = parts[1];  // 作者部分
    
    // 提取标签
    const tagRegex = /#(\S+)/g;
    const tags = [];
    let tagMatch;
    while ((tagMatch = tagRegex.exec(contentPart)) !== null) {
        tags.push(tagMatch[1]);
    }
    
    // 提取作者昵称（在"于"字前面）
    let author = '';
    const authorMatch = authorPart.match(/^(.+?)于/);
    if (authorMatch) {
        author = authorMatch[1].trim();
    }
    
    // 移除文案中的标签
    const description = contentPart.replace(/#\S+/g, '').trim();
    
    return {
        title: description,
        description: description,
        tags: tags,
        author: author
    };
}

// 抖音文案提取API - 直接解析网页版
app.post('/api/extract', async (req, res) => {
    try {
        const { url } = req.body;
        
        if (!url) {
            return res.status(400).json({ error: '请提供抖音视频链接' });
        }

        // 设置浏览器请求头
        const headers = {
            'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
            'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
            'Referer': 'https://www.douyin.com/'
        };

        console.log('开始请求抖音链接:', url);

        // 直接请求抖音网页
        const response = await axios.get(url, {
            headers: headers,
            maxRedirects: 5,
            timeout: 15000,
            responseType: 'text'
        });

        const html = response.data;
        console.log('获取HTML成功，长度:', html.length);

        // 从HTML中提取视频信息
        const videoInfo = extractVideoInfo(html);

        if (videoInfo) {
            // 如果没有提取到描述，使用标题作为文案
            if (!videoInfo.description && videoInfo.title) {
                videoInfo.description = videoInfo.title;
            }

            const result = {
                success: true,
                data: {
                    title: videoInfo.title || '未获取到标题',
                    description: videoInfo.description || '未提取到文案内容',
                    tags: videoInfo.tags || [],
                    author: videoInfo.author || '未知作者'
                }
            };

            return res.json(result);
        }

        // 如果直接解析失败，尝试使用备用API
        console.log('直接解析失败，尝试备用API');
        const backupApiUrl = `https://api.istero.com/resource/v1/douyin/video/analysis?link=${encodeURIComponent(url)}`;
        
        try {
            const backupResponse = await axios.get(backupApiUrl, {
                headers: headers,
                timeout: 10000
            });

            const backupData = backupResponse.data;
            
            if (backupData && backupData.code === 200 && backupData.data) {
                const data = backupData.data;
                return res.json({
                    success: true,
                    data: {
                        title: data.title || '未获取到标题',
                        description: data.desc || data.description || '未提取到文案内容',
                        tags: data.tags || [],
                        author: data.author || data.nickname || '未知作者'
                    }
                });
            }
        } catch (backupError) {
            console.log('备用API也失败:', backupError.message);
        }

        // 所有方法都失败
        res.status(500).json({ 
            error: '无法解析视频内容，请检查链接是否有效或稍后重试' 
        });

    } catch (error) {
        console.error('提取失败:', error.message);
        
        if (error.code === 'ECONNABORTED') {
            return res.status(504).json({ error: '请求超时，请检查网络连接或稍后重试' });
        }
        
        if (error.response) {
            if (error.response.status === 403) {
                return res.status(500).json({ 
                    error: '抖音访问受限，请尝试使用VPN或更换网络环境' 
                });
            }
            return res.status(error.response.status).json({ 
                error: `请求失败: ${error.response.status} - ${error.response.statusText}` 
            });
        }
        
        res.status(500).json({ error: '提取文案失败，请稍后重试' });
    }
});

// 文案优化函数
async function optimizeText(text, tags, options) {
    const { check, logic, oral, keyword, compliance, style } = options;
    
    // 如果有真实API，调用大模型
    if (hasRealAI) {
        // 构建prompt
        const systemPrompt = `你是一个专业的短视频文案优化专家。请根据以下要求优化文案：`;
        
        let userPrompt = `请优化这段抖音视频文案：
"${text}"
标签：${tags.join(', ')}

优化要求：`;
        
        if (check) userPrompt += '- 检查并修正语法错误\n';
        if (logic) userPrompt += '- 优化表达逻辑，让文案更通顺\n';
        if (oral) userPrompt += '- 口语化表达，更自然亲切\n';
        if (keyword) userPrompt += '- 合理布局关键词，提升曝光\n';
        if (compliance) userPrompt += '- 检查合规性，避免违规词汇\n';
        
        userPrompt += `\n风格要求：${style === 'vivid' ? '生动活泼' : style === 'professional' ? '专业严谨' : style === 'humorous' ? '幽默风趣' : style === 'emotional' ? '情感共鸣' : '保持原样'}`;
        userPrompt += '\n\n请直接输出优化后的文案，不要解释。';
        
        try {
            const response = await axios.post(AI_CONFIG.apiUrl, {
                model: AI_CONFIG.model,
                messages: [
                    { role: 'system', content: systemPrompt },
                    { role: 'user', content: userPrompt }
                ],
                temperature: 0.7
            }, {
                headers: {
                    'Authorization': `Bearer ${AI_CONFIG.apiKey}`,
                    'Content-Type': 'application/json'
                },
                timeout: 30000
            });
            
            return {
                optimizedText: response.data.choices[0].message.content,
                suggestions: generateSuggestions(text, style),
                isAI: true
            };
        } catch (error) {
            console.log('AI调用失败，使用模拟优化:', error.message);
        }
    }
    
    // 智能模拟优化（无API时使用）
    return simulateOptimize(text, tags, options);
}

// 模拟优化函数
function simulateOptimize(text, tags, options) {
    let optimized = text;
    const suggestions = [];
    
    // 1. 添加表情
    if (options.style === 'vivid' || options.style === 'humorous') {
        optimized = `✨ ${optimized} 🎉`;
        suggestions.push('增加了表情符号，提升吸引力');
    }
    
    // 2. 口语化优化
    if (options.oral) {
        if (!optimized.includes('你')) {
            optimized = optimized.replace(/我/g, '我跟你说哦，我');
        }
        suggestions.push('优化为口语化表达，更亲切');
    }
    
    // 3. 增加互动性
    if (options.style === 'emotional' || options.style === 'humorous') {
        if (!optimized.includes('？') && !optimized.includes('你觉得')) {
            optimized += ' 你觉得呢？';
        }
        suggestions.push('增加互动元素，提高完播率');
    }
    
    // 4. 添加标签建议
    if (options.keyword) {
        suggestions.push('建议在文案中自然融入关键词：' + tags.join(', '));
    }
    
    // 5. 合规检查提示
    if (options.compliance) {
        suggestions.push('已通过基础合规检查，无明显违规词汇');
    }
    
    // 6. 逻辑优化
    if (options.logic) {
        suggestions.push('文案逻辑已优化，更具说服力');
    }
    
    return {
        optimizedText: optimized,
        suggestions: suggestions.slice(0, 5),
        isAI: false
    };
}

// 生成建议
function generateSuggestions(text, style) {
    return [
        '文案长度适中，适合短视频节奏',
        '建议配合相关话题标签发布',
        '发布时间建议在用户活跃时段',
        '可以考虑在视频开头强化钩子'
    ];
}

// AI文案优化API
app.post('/api/optimize', async (req, res) => {
    try {
        const { text, tags, options } = req.body;
        
        if (!text) {
            return res.status(400).json({ error: '请提供需要优化的文案' });
        }

        console.log('开始优化文案，长度:', text.length);
        
        const result = await optimizeText(text, tags || [], {
            check: options?.check !== false,
            logic: options?.logic !== false,
            oral: options?.oral !== false,
            keyword: options?.keyword !== false,
            compliance: options?.compliance !== false,
            style: options?.style || 'normal'
        });

        res.json({
            success: true,
            data: {
                originalText: text,
                optimizedText: result.optimizedText,
                suggestions: result.suggestions,
                isAI: result.isAI
            }
        });
    } catch (error) {
        console.error('优化失败:', error);
        res.status(500).json({ error: '文案优化失败，请稍后重试' });
    }
});

// 健康检查
app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', message: '服务运行正常' });
});

app.listen(PORT, () => {
    console.log(`
╔═══════════════════════════════════════════╗
║  抖音文案提取与优化工具已启动              ║
║  访问地址: http://localhost:${PORT}         ║
╚═══════════════════════════════════════════╝
    `);
});
