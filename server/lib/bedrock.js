/**
 * AWS Bedrock AI Analysis Service
 * Ported from vapt-report-generator-main/lib/bedrock.ts
 * 
 * Analyzes vulnerabilities using Claude via AWS Bedrock
 * and generates structured VAPT-grade analysis.
 */

let BedrockRuntimeClient, InvokeModelCommand;
try {
  const bedrock = require('@aws-sdk/client-bedrock-runtime');
  BedrockRuntimeClient = bedrock.BedrockRuntimeClient;
  InvokeModelCommand = bedrock.InvokeModelCommand;
} catch {
  console.warn('⚠️  @aws-sdk/client-bedrock-runtime not installed — AI analysis disabled');
}

const getConfig = () => ({
  modelId: process.env.BEDROCK_MODEL_ID || 'anthropic.claude-3-5-sonnet-20241022-v2:0',
  awsRegion: process.env.AWS_REGION || 'us-east-1',
});

async function getClient() {
  if (!BedrockRuntimeClient) throw new Error('AWS Bedrock SDK not installed. Run: npm install @aws-sdk/client-bedrock-runtime');
  const config = getConfig();
  return new BedrockRuntimeClient({ region: config.awsRegion });
}

/**
 * Analyze a single vulnerability with Claude
 */
async function analyzeVulnerability(vulnData) {
  const client = await getClient();
  const config = getConfig();
  const prompt = createAnalysisPrompt(vulnData);

  const command = new InvokeModelCommand({
    modelId: config.modelId,
    contentType: 'application/json',
    accept: 'application/json',
    body: Buffer.from(JSON.stringify({
      anthropic_version: 'bedrock-2023-05-31',
      max_tokens: 10000,
      temperature: 0.28,
      messages: [{ role: 'user', content: prompt }],
    })),
  });

  const response = await client.send(command);
  const responseBody = JSON.parse(new TextDecoder().decode(response.body));
  return parseAnalysisResponse(responseBody.content[0].text, vulnData);
}

/**
 * Batch analyze multiple vulnerabilities (chunks of 3, 2s delay)
 */
async function batchAnalyzeVulnerabilities(vulnerabilities) {
  const startTime = Date.now();
  const findings = [];
  const chunkSize = 3;

  for (let i = 0; i < vulnerabilities.length; i += chunkSize) {
    const chunk = vulnerabilities.slice(i, i + chunkSize);
    const chunkResults = await Promise.all(chunk.map(v => analyzeVulnerability(v)));
    findings.push(...chunkResults);

    if (i + chunkSize < vulnerabilities.length) {
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
  }

  const severityBreakdown = findings.reduce((acc, f) => {
    acc[f.vulnerability.severity] = (acc[f.vulnerability.severity] || 0) + 1;
    return acc;
  }, {});

  return {
    findings,
    summary: { totalFindings: findings.length, severityBreakdown, recommendations: generateRecommendations(findings) },
    processingTime: Date.now() - startTime,
  };
}

/**
 * Parse JSON from various security tool formats (Burp, ZAP, generic)
 */
function parseSecurityToolJSON(jsonData) {
  const vulns = [];

  // Burp VAPT Recorder format: { findings: [...] }
  if (jsonData.findings && Array.isArray(jsonData.findings)) {
    for (const finding of jsonData.findings) {
      vulns.push({
        name: finding.name || 'Unknown Vulnerability',
        severity: finding.severity || 'MEDIUM',
        issueBackground: finding.notes || finding.description,
        url: finding.requests?.[0]?.url,
        host: finding.requests?.[0]?.host,
        method: finding.requests?.[0]?.method,
        request: (finding.requests?.[0]?.requestHeaders || '') + '\n\n' + (finding.requests?.[0]?.requestBody || ''),
        response: finding.requests?.[0]?.responseHeaders,
      });
    }
  }
  // Burp Suite native: { issues: [...] }
  else if (jsonData.issues && Array.isArray(jsonData.issues)) {
    for (const issue of jsonData.issues) {
      vulns.push({
        name: issue.issueName || issue.name || 'Unknown Vulnerability',
        url: issue.url, host: issue.host, path: issue.path,
        method: issue.httpMessages?.[0]?.method,
        request: issue.httpMessages?.[0]?.request,
        response: issue.httpMessages?.[0]?.response,
        severity: issue.severity, confidence: issue.confidence,
        issueBackground: issue.issueBackground,
        mitigationBackground: issue.mitigationBackground,
      });
    }
  }
  // Generic array format
  else if (Array.isArray(jsonData)) {
    for (const item of jsonData) {
      vulns.push({
        name: item.title || item.name || item.vulnerability || 'Unknown',
        url: item.url || item.target,
        severity: item.severity || item.risk,
        issueBackground: item.description || item.summary,
        mitigationBackground: item.solution || item.mitigation,
      });
    }
  }

  return vulns;
}

// ─── Private helpers ────────────────────────────────────────

function createAnalysisPrompt(vulnData) {
  const outputFormat = '{"vulnerability":{"name":"","severity":"CRITICAL|HIGH|MEDIUM|LOW|INFO","cvssScore":0,"cvssVector":"","description":"","technicalDetails":"","impact":"","exploitability":"","mitigation":"","references":[]},"confidence":0,"reasoning":""}';

  return `You are a cybersecurity expert analyzing vulnerabilities for a professional VAPT report.

**Vulnerability:**
${vulnData.name}
URL: ${vulnData.url || 'N/A'}
Method: ${vulnData.method || 'N/A'}

**Request Details:**
${vulnData.request ? `Request: ${vulnData.request.slice(0, 30000)}` : 'No request data'}

**Response Details:**
${vulnData.response ? `Response: ${vulnData.response.slice(0, 30000)}` : 'No response data'}

**Context:**
${vulnData.issueBackground || vulnData.issueDetail || 'No additional context provided'}

**Severity Guidelines:**
- CRITICAL: RCE, SQL injection with data access, authentication bypass
- HIGH: XSS, CSRF, privilege escalation, sensitive data exposure
- MEDIUM: Information disclosure, weak encryption, session issues
- LOW: Missing headers, weak passwords, minor misconfigurations
- INFO: Best practices, recommendations

**Instructions:**
Give detailed report. Provide a structured analysis in the following JSON format:
${outputFormat}

Respond only with valid JSON.`;
}

function parseAnalysisResponse(response, originalData) {
  try {
    const jsonMatch = response.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error('No valid JSON found in response');
    const parsed = JSON.parse(jsonMatch[0]);

    if (!parsed.vulnerability || !parsed.confidence) throw new Error('Missing required fields');
    if (parsed.vulnerability.cvssScore < 0 || parsed.vulnerability.cvssScore > 10) {
      parsed.vulnerability.cvssScore = fallbackCVSS(parsed.vulnerability.severity);
    }
    return parsed;
  } catch {
    // Return a basic analysis if AI response parsing fails
    return {
      vulnerability: {
        name: originalData.name, severity: (originalData.severity || 'MEDIUM').toUpperCase(),
        cvssScore: fallbackCVSS(originalData.severity || 'MEDIUM'),
        cvssVector: '', description: originalData.issueBackground || 'AI analysis failed — manual review required.',
        technicalDetails: '', impact: 'Requires manual assessment.', exploitability: '',
        mitigation: originalData.mitigationBackground || 'Refer to vendor documentation.',
        references: [],
      },
      confidence: 30,
      reasoning: 'Fallback analysis due to AI response parsing failure',
    };
  }
}

function fallbackCVSS(severity) {
  const map = { CRITICAL: 9.0, HIGH: 7.5, MEDIUM: 5.0, LOW: 2.5, INFO: 0.0 };
  return map[(severity || '').toUpperCase()] || 5.0;
}

function generateRecommendations(findings) {
  const recs = ['Prioritize fixing CRITICAL and HIGH severity vulnerabilities first', 'Implement security headers and best practices', 'Regular security testing and code reviews'];
  const critical = findings.filter(f => f.vulnerability.severity === 'CRITICAL').length;
  const high = findings.filter(f => f.vulnerability.severity === 'HIGH').length;
  if (critical > 0) recs.unshift(`Address ${critical} critical vulnerabilities immediately`);
  if (high > 0) recs.push(`Schedule mitigation for ${high} high severity issues`);
  return recs;
}

/**
 * Check if Bedrock SDK is available
 */
function isAvailable() {
  return !!BedrockRuntimeClient;
}

module.exports = {
  analyzeVulnerability,
  batchAnalyzeVulnerabilities,
  parseSecurityToolJSON,
  isAvailable,
};
