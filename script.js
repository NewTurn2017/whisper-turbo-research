// Smooth Scrolling for Navigation
document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', function (e) {
        e.preventDefault();
        const target = document.querySelector(this.getAttribute('href'));
        if (target) {
            const offsetTop = target.offsetTop - 100;
            window.scrollTo({
                top: offsetTop,
                behavior: 'smooth'
            });
        }
    });
});

// Navbar Scroll Effect
let lastScroll = 0;
const navbar = document.querySelector('.navbar');

window.addEventListener('scroll', () => {
    const currentScroll = window.pageYOffset;
    
    if (currentScroll <= 0) {
        navbar.style.boxShadow = '0 2px 20px rgba(0, 0, 0, 0.05)';
    } else {
        navbar.style.boxShadow = '0 2px 30px rgba(0, 0, 0, 0.1)';
    }
    
    lastScroll = currentScroll;
});

// Technical Terms Tooltip System
const tooltipElement = document.getElementById('tooltip');
const terms = document.querySelectorAll('.term');

// Technical term explanations database
const termExplanations = {
    'Sherpa-ONNX': '고성능 음성 인식을 위한 오픈소스 프레임워크. 모바일 기기에서 실시간으로 음성을 텍스트로 변환할 수 있게 해주는 도구입니다.',
    'Whisper-Turbo': 'OpenAI에서 개발한 Whisper 모델의 고속 버전. 더 빠른 처리 속도로 실시간 음성 인식이 가능합니다.',
    'INT8': '8비트 정수 양자화 기술. AI 모델의 크기를 줄이고 속도를 높이면서도 정확도는 유지하는 최적화 방법입니다.',
    'RTF': 'Real-Time Factor의 약자. 1초의 오디오를 처리하는데 걸리는 시간을 나타냅니다. RTF가 1보다 작으면 실시간 처리가 가능합니다.',
    'NNAPI': 'Android Neural Networks API. 안드로이드 기기의 AI 전용 하드웨어를 활용하여 처리 속도를 높이는 기술입니다.',
    'Hexagon DSP': '퀄컴 프로세서에 탑재된 AI 전용 칩. 일반 CPU보다 훨씬 빠르고 효율적으로 AI 연산을 처리합니다.',
    'CoreML': '애플의 머신러닝 프레임워크. iPhone과 iPad의 Neural Engine을 활용하여 AI 모델을 빠르게 실행합니다.',
    'Neural Engine': '애플이 개발한 AI 전용 프로세서. iPhone과 iPad에서 음성 인식, 이미지 처리 등을 고속으로 처리합니다.',
    'WebSocket': '실시간 양방향 통신 프로토콜. 서버와 클라이언트가 지속적으로 연결되어 즉시 데이터를 주고받을 수 있습니다.',
    'PCM': 'Pulse Code Modulation. 아날로그 음성을 디지털로 변환하는 가장 기본적인 방식으로, 압축하지 않은 원본 품질의 오디오입니다.',
    'VAD': 'Voice Activity Detection. 음성이 있는 부분과 없는 부분을 자동으로 구분하여 불필요한 처리를 줄이는 기술입니다.',
    'Flutter': '구글이 개발한 크로스플랫폼 앱 개발 프레임워크. 하나의 코드로 Android와 iOS 앱을 동시에 개발할 수 있습니다.',
    '오디오 캡처': '마이크나 시스템 사운드를 디지털 데이터로 변환하여 컴퓨터가 처리할 수 있게 만드는 과정입니다.',
    'AI 처리': '인공지능 알고리즘을 사용하여 음성을 분석하고 텍스트로 변환하는 과정입니다.',
    '8비트 정수로 모델 크기를 줄이는 기술': '32비트 실수를 8비트 정수로 변환하여 모델 크기를 1/4로 줄이면서도 성능은 유지하는 기술입니다.',
    '실시간 대비 처리 속도 비율': '1초의 오디오를 몇 초 만에 처리하는지 나타내는 지표. 0.7이면 1초 오디오를 0.7초에 처리합니다.',
    '실시간 대비 처리 속도': '실제 오디오 길이 대비 AI 처리 시간의 비율. 1보다 작으면 실시간보다 빠른 처리가 가능합니다.',
    '안드로이드 신경망 처리 API': '안드로이드 8.1부터 지원되는 하드웨어 가속 API로, AI 연산을 최적화합니다.',
    '퀄컴의 AI 전용 프로세서': 'Snapdragon 칩셋에 내장된 AI 가속기로, 일반 CPU보다 10배 이상 빠른 AI 처리가 가능합니다.',
    '애플의 머신러닝 프레임워크': 'iOS 11부터 지원되는 애플의 AI 프레임워크로, 앱에서 쉽게 AI 기능을 구현할 수 있습니다.',
    '애플의 AI 전용 칩': 'A11 Bionic부터 탑재된 AI 전용 프로세서로, 초당 수조 번의 연산이 가능합니다.',
    '압축되지 않은 원본 오디오 형식': 'MP3나 AAC와 달리 압축하지 않은 원본 품질의 오디오로, 품질은 높지만 용량이 큽니다.',
    '음성 활동 감지': '배경 소음과 실제 음성을 구분하여, 음성이 있을 때만 인식 처리를 수행하는 효율적인 기술입니다.',
    '크로스플랫폼 모바일 개발 프레임워크': '하나의 코드베이스로 여러 플랫폼(Android, iOS, Web)용 앱을 동시에 개발할 수 있는 도구입니다.',
    '음성 신호를 디지털 데이터로 변환': '아날로그 음파를 컴퓨터가 이해할 수 있는 0과 1의 디지털 신호로 변환하는 과정입니다.',
    '실시간 양방향 통신 프로토콜': 'HTTP와 달리 서버와 클라이언트가 계속 연결을 유지하여 즉각적인 데이터 전송이 가능한 통신 방식입니다.',
    'Snapdragon': '퀄컴사가 개발한 모바일 프로세서 브랜드. 스마트폰과 태블릿에서 주로 사용되는 고성능 칩셋입니다.',
    'A16 Bionic': '애플이 iPhone 14 Pro에 탑재한 프로세서. 6코어 CPU와 5코어 GPU, 16코어 Neural Engine을 포함합니다.',
    'TOPS': 'Tera Operations Per Second. 초당 수조 번의 연산 처리 능력을 나타내는 단위로, AI 칩의 성능 지표입니다.',
    '양자화': 'AI 모델의 정밀도를 낮춰 크기와 연산량을 줄이는 기술. 모바일 환경에서 필수적인 최적화 방법입니다.',
    '추론': 'AI 모델이 입력 데이터를 분석하여 결과를 도출하는 과정. 학습된 모델을 실제로 사용하는 단계입니다.',
    '오버랩': '연속된 오디오 청크 간에 겹치는 부분. 끊김 없는 음성 인식을 위해 필요한 기술입니다.',
    '청크': '전체 데이터를 작은 단위로 나눈 조각. 실시간 처리를 위해 오디오를 작은 단위로 처리합니다.',
    '버퍼링': '데이터를 임시 저장하여 안정적인 스트리밍을 보장하는 기술. 네트워크 지연을 보완합니다.',
    '비트레이트': '초당 전송되는 데이터의 양. 높을수록 품질이 좋지만 더 많은 네트워크 대역폭이 필요합니다.',
    '지연시간': '입력부터 출력까지 걸리는 시간. 실시간 시스템에서는 최소화해야 하는 중요한 지표입니다.',
    'Word by Word': '단어 단위로 즉시 인식하여 표시하는 방식. 실시간성이 높지만 문맥 이해가 제한적입니다.',
    'Segment': '문장이나 구 단위로 인식하는 방식. 문맥을 고려하여 더 정확한 인식이 가능합니다.',
    '전사': '음성을 문자로 변환하는 과정. Speech-to-Text의 한국어 표현입니다.',
    '번역': '한 언어를 다른 언어로 변환하는 과정. 실시간 자막에서는 음성 인식 후 번역이 수행됩니다.',
    'MVP': 'Minimum Viable Product. 핵심 기능만 포함한 최소 기능 제품으로, 빠른 검증을 위한 초기 버전입니다.',
    '베타 버전': '정식 출시 전 테스트 버전. 실제 사용자들의 피드백을 받아 개선하는 단계입니다.',
    '프로덕션': '실제 서비스 환경. 개발 완료 후 사용자에게 제공되는 최종 단계입니다.',
    '하이브리드': '온디바이스와 클라우드를 함께 사용하는 방식. 장점을 결합하여 효율성을 높입니다.',
    '온디바이스': '기기 내에서 모든 처리가 이루어지는 방식. 인터넷 연결 없이도 작동하며 프라이버시가 보장됩니다.'
};

// Add tooltips to all terms
terms.forEach(term => {
    term.addEventListener('mouseenter', (e) => {
        const tooltipText = term.getAttribute('data-tooltip');
        const explanation = termExplanations[tooltipText] || tooltipText;
        
        tooltipElement.textContent = explanation;
        tooltipElement.classList.add('active');
        
        // Position tooltip
        const rect = term.getBoundingClientRect();
        const tooltipRect = tooltipElement.getBoundingClientRect();
        
        let left = rect.left + (rect.width / 2) - (tooltipRect.width / 2);
        let top = rect.top - tooltipRect.height - 10;
        
        // Adjust if tooltip goes off screen
        if (left < 10) left = 10;
        if (left + tooltipRect.width > window.innerWidth - 10) {
            left = window.innerWidth - tooltipRect.width - 10;
        }
        
        if (top < 10) {
            top = rect.bottom + 10;
            tooltipElement.style.transform = 'translateY(0)';
        }
        
        tooltipElement.style.left = `${left}px`;
        tooltipElement.style.top = `${top}px`;
    });
    
    term.addEventListener('mouseleave', () => {
        tooltipElement.classList.remove('active');
    });
});

// Animate numbers on scroll
const animateValue = (element, start, end, duration) => {
    const startTimestamp = Date.now();
    const step = () => {
        const timestamp = Date.now();
        const progress = Math.min((timestamp - startTimestamp) / duration, 1);
        const value = Math.floor(progress * (end - start) + start);
        element.textContent = value;
        if (progress < 1) {
            window.requestAnimationFrame(step);
        }
    };
    window.requestAnimationFrame(step);
};

// Intersection Observer for animations
const observerOptions = {
    threshold: 0.1,
    rootMargin: '0px 0px -100px 0px'
};

const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
        if (entry.isIntersecting) {
            entry.target.classList.add('animated');
            
            // Animate progress bars
            if (entry.target.classList.contains('progress-fill')) {
                const width = entry.target.style.width;
                entry.target.style.width = '0';
                setTimeout(() => {
                    entry.target.style.width = width;
                }, 100);
            }
            
            // Animate metric values
            if (entry.target.classList.contains('metric-value')) {
                const text = entry.target.textContent;
                const match = text.match(/[\d.]+/);
                if (match) {
                    const value = parseFloat(match[0]);
                    const isDecimal = text.includes('.');
                    if (isDecimal) {
                        entry.target.textContent = '0.0' + text.replace(/[\d.]+/, '');
                        setTimeout(() => {
                            entry.target.textContent = text;
                        }, 100);
                    } else {
                        animateValue(entry.target, 0, value, 1000);
                    }
                }
            }
        }
    });
}, observerOptions);

// Observe all animatable elements
document.querySelectorAll('.progress-fill, .metric-value, .card, .section').forEach(el => {
    observer.observe(el);
});

// Circular Progress Animation
const circularProgress = document.querySelectorAll('.circular-progress');

const animateCircularProgress = (element) => {
    const percent = element.getAttribute('data-percent');
    const circle = element.querySelector('.progress-circle');
    const percentText = element.querySelector('.percent');
    
    // Calculate stroke-dashoffset based on percentage
    const offset = 283 - (283 * percent) / 100;
    
    setTimeout(() => {
        circle.style.strokeDashoffset = offset;
        
        // Animate number
        let currentPercent = 0;
        const increment = percent / 50; // 50 steps
        const timer = setInterval(() => {
            currentPercent += increment;
            if (currentPercent >= percent) {
                currentPercent = percent;
                clearInterval(timer);
            }
            percentText.textContent = Math.floor(currentPercent) + '%';
        }, 20);
    }, 300);
};

// Observe circular progress elements
const progressObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
        if (entry.isIntersecting && entry.target.classList.contains('circular-progress')) {
            animateCircularProgress(entry.target);
        }
    });
}, observerOptions);

circularProgress.forEach(progress => {
    progressObserver.observe(progress);
});

// Add active state to nav links based on scroll position
const sections = document.querySelectorAll('section[id]');
const navLinks = document.querySelectorAll('.nav-link');

window.addEventListener('scroll', () => {
    let current = '';
    
    sections.forEach(section => {
        const sectionTop = section.offsetTop;
        const sectionHeight = section.clientHeight;
        if (window.pageYOffset >= sectionTop - 200) {
            current = section.getAttribute('id');
        }
    });
    
    navLinks.forEach(link => {
        link.classList.remove('active');
        if (link.getAttribute('href').substring(1) === current) {
            link.classList.add('active');
        }
    });
});

// Mobile menu toggle (if needed)
const createMobileMenu = () => {
    const navContainer = document.querySelector('.nav-container');
    const menuButton = document.createElement('button');
    menuButton.className = 'mobile-menu-toggle';
    menuButton.innerHTML = '<i class="fas fa-bars"></i>';
    
    menuButton.addEventListener('click', () => {
        document.querySelector('.nav-menu').classList.toggle('active');
    });
    
    if (window.innerWidth <= 768) {
        navContainer.appendChild(menuButton);
    }
};

// Initialize mobile menu on load and resize
window.addEventListener('DOMContentLoaded', createMobileMenu);
window.addEventListener('resize', () => {
    const existingButton = document.querySelector('.mobile-menu-toggle');
    if (window.innerWidth <= 768 && !existingButton) {
        createMobileMenu();
    } else if (window.innerWidth > 768 && existingButton) {
        existingButton.remove();
    }
});

// Print functionality
const addPrintButton = () => {
    const footer = document.querySelector('.footer');
    const printButton = document.createElement('button');
    printButton.className = 'print-button';
    printButton.innerHTML = '<i class="fas fa-print"></i> 인쇄';
    printButton.style.cssText = `
        position: fixed;
        bottom: 20px;
        right: 20px;
        padding: 1rem 2rem;
        background: linear-gradient(135deg, #4A90E2, #7B68EE);
        color: white;
        border: none;
        border-radius: 50px;
        cursor: pointer;
        font-size: 1rem;
        font-weight: 500;
        box-shadow: 0 4px 20px rgba(0, 0, 0, 0.2);
        transition: all 0.3s ease;
        z-index: 999;
    `;
    
    printButton.addEventListener('click', () => {
        window.print();
    });
    
    printButton.addEventListener('mouseenter', () => {
        printButton.style.transform = 'translateY(-2px)';
        printButton.style.boxShadow = '0 6px 25px rgba(0, 0, 0, 0.3)';
    });
    
    printButton.addEventListener('mouseleave', () => {
        printButton.style.transform = 'translateY(0)';
        printButton.style.boxShadow = '0 4px 20px rgba(0, 0, 0, 0.2)';
    });
    
    document.body.appendChild(printButton);
};

// Initialize print button
addPrintButton();

// Page load animation
window.addEventListener('load', () => {
    document.body.classList.add('loaded');
    
    // Animate hero section
    const heroElements = document.querySelectorAll('.hero-content > *');
    heroElements.forEach((el, index) => {
        el.style.opacity = '0';
        el.style.transform = 'translateY(20px)';
        setTimeout(() => {
            el.style.transition = 'all 0.6s ease';
            el.style.opacity = '1';
            el.style.transform = 'translateY(0)';
        }, index * 100);
    });
});

console.log('Whisper-Turbo Presentation Loaded Successfully! 🚀');