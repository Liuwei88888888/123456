// DOM元素
const videoUrlInput = document.getElementById('videoUrl');
const extractBtn = document.getElementById('extractBtn');
const loading = document.getElementById('loading');
const resultSection = document.getElementById('resultSection');
const optimizedSection = document.getElementById('optimizedSection');
const originalText = document.getElementById('originalText');
const tagsContainer = document.getElementById('tagsContainer');
const optimizeBtn = document.getElementById('optimizeBtn');
const optimizedText = document.getElementById('optimizedText');
const copyBtn = document.getElementById('copyBtn');
const resetBtn = document.getElementById('resetBtn');
const suggestionsList = document.getElementById('suggestionsList');
const errorToast = document.getElementById('errorToast');
const errorMessage = document.getElementById('errorMessage');
const successToast = document.getElementById('successToast');

// 优化选项复选框
const optCheck = document.getElementById('optCheck');
const optLogic = document.getElementById('optLogic');
const optOral = document.getElementById('optOral');
const optKeyword = document.getElementById('optKeyword');
const optCompliance = document.getElementById('optCompliance');
const optimizeStyle = document.getElementById('optimizeStyle');

// 存储提取的数据
let extractedData = {
    text: '',
    tags: []
};

// 显示错误提示
function showError(message) {
    errorMessage.textContent = message;
    errorToast.classList.remove('hidden');
    setTimeout(() => {
        errorToast.classList.add('hidden');
    }, 3000);
}

// 显示成功提示
function showSuccess() {
    successToast.classList.remove('hidden');
    setTimeout(() => {
        successToast.classList.add('hidden');
    }, 2000);
}

// 显示/隐藏加载状态
function showLoading(show) {
    if (show) {
        loading.classList.remove('hidden');
        extractBtn.disabled = true;
        optimizeBtn.disabled = true;
    } else {
        loading.classList.add('hidden');
        extractBtn.disabled = false;
        optimizeBtn.disabled = false;
    }
}

// 验证抖音链接
function isValidDouyinUrl(url) {
    if (!url || url.trim() === '') {
        return false;
    }
    const douyinPatterns = [
        /^https?:\/\/v\.douyin\.com\/.+$/,
        /^https?:\/\/www\.iesdouyin\.com\/.+$/,
        /^https?:\/\/m\.iesdouyin\.com\/.+$/,
        /^https?:\/\/.*douyin\.com\/.+$/
    ];
    return douyinPatterns.some(pattern => pattern.test(url.trim()));
}

// 提取文案
async function extractText() {
    const url = videoUrlInput.value.trim();
    
    if (!url) {
        showError('请输入抖音视频链接');
        return;
    }
    
    if (!isValidDouyinUrl(url)) {
        showError('请输入有效的抖音视频链接');
        return;
    }
    
    showLoading(true);
    
    try {
        const response = await fetch('/api/extract', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ url })
        });
        
        const data = await response.json();
        
        if (!response.ok) {
            throw new Error(data.error || '提取失败');
        }
        
        if (data.success) {
            // 保存提取的数据
            extractedData.text = data.data.description || data.data.title || '';
            extractedData.tags = data.data.tags || [];
            
            // 显示原文案
            originalText.value = extractedData.text;
            
            // 显示标签
            renderTags(extractedData.tags);
            
            // 显示结果区域
            resultSection.classList.remove('hidden');
            optimizedSection.classList.add('hidden');
            
            // 滚动到结果区域
            setTimeout(() => {
                resultSection.scrollIntoView({ behavior: 'smooth' });
            }, 100);
        } else {
            throw new Error('提取失败，请稍后重试');
        }
    } catch (error) {
        console.error('提取错误:', error);
        showError(error.message || '提取失败，请检查网络连接');
    } finally {
        showLoading(false);
    }
}

// 渲染标签
function renderTags(tags) {
    tagsContainer.innerHTML = '';
    if (tags && tags.length > 0) {
        tags.forEach(tag => {
            const tagElement = document.createElement('span');
            tagElement.className = 'tag';
            tagElement.textContent = `#${tag}`;
            tagsContainer.appendChild(tagElement);
        });
    } else {
        const noTag = document.createElement('span');
        noTag.style.color = 'var(--text-secondary)';
        noTag.style.fontSize = '14px';
        noTag.textContent = '暂无标签';
        tagsContainer.appendChild(noTag);
    }
}

// 获取优化选项
function getOptimizeOptions() {
    return {
        checkGrammar: optCheck.checked,
        optimizeLogic: optLogic.checked,
        optimizeOral: optOral.checked,
        keywordLayout: optKeyword.checked,
        complianceCheck: optCompliance.checked,
        style: optimizeStyle.value
    };
}

// AI优化文案
async function optimizeText() {
    if (!extractedData.text) {
        showError('请先提取文案');
        return;
    }
    
    showLoading(true);
    
    try {
        const options = getOptimizeOptions();
        
        const response = await fetch('/api/optimize', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                text: extractedData.text,
                tags: extractedData.tags,
                options
            })
        });
        
        const data = await response.json();
        
        if (!response.ok) {
            throw new Error(data.error || '优化失败');
        }
        
        if (data.success) {
            // 显示优化后文案
            optimizedText.value = data.data.optimizedText;
            
            // 显示建议
            renderSuggestions(data.data.suggestions || []);
            
            // 显示优化结果区域
            optimizedSection.classList.remove('hidden');
            
            // 滚动到优化结果
            setTimeout(() => {
                optimizedSection.scrollIntoView({ behavior: 'smooth' });
            }, 100);
        } else {
            throw new Error('优化失败，请稍后重试');
        }
    } catch (error) {
        console.error('优化错误:', error);
        showError(error.message || '优化失败，请检查网络连接');
    } finally {
        showLoading(false);
    }
}

// 渲染建议
function renderSuggestions(suggestions) {
    suggestionsList.innerHTML = '';
    if (suggestions && suggestions.length > 0) {
        suggestions.forEach(suggestion => {
            const li = document.createElement('li');
            li.textContent = suggestion;
            suggestionsList.appendChild(li);
        });
    } else {
        const li = document.createElement('li');
        li.textContent = '暂无额外建议';
        suggestionsList.appendChild(li);
    }
}

// 复制文案
async function copyText() {
    const text = optimizedText.value;
    if (!text) {
        showError('没有可复制的内容');
        return;
    }
    
    try {
        await navigator.clipboard.writeText(text);
        showSuccess();
    } catch (error) {
        // 降级方案
        optimizedText.select();
        document.execCommand('copy');
        showSuccess();
    }
}

// 重置
function reset() {
    videoUrlInput.value = '';
    originalText.value = '';
    optimizedText.value = '';
    tagsContainer.innerHTML = '';
    suggestionsList.innerHTML = '';
    extractedData = { text: '', tags: [] };
    resultSection.classList.add('hidden');
    optimizedSection.classList.add('hidden');
    
    // 滚动到顶部
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

// 事件监听
extractBtn.addEventListener('click', extractText);
optimizeBtn.addEventListener('click', optimizeText);
copyBtn.addEventListener('click', copyText);
resetBtn.addEventListener('click', reset);

// 回车键提取
videoUrlInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        extractText();
    }
});

// 粘贴自动提取（可选）
videoUrlInput.addEventListener('paste', () => {
    setTimeout(() => {
        if (isValidDouyinUrl(videoUrlInput.value)) {
            // 自动提取（可选择是否开启）
            // extractText();
        }
    }, 100);
});

// 页面加载完成检查服务状态
window.addEventListener('load', async () => {
    try {
        const response = await fetch('/api/health');
        const data = await response.json();
        console.log('服务状态:', data.message);
    } catch (error) {
        console.log('服务检查失败，可能后端服务未启动');
    }
});
