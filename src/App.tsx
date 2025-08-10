import { useState, useEffect } from 'react'
import * as proveAuth from '@prove-identity/prove-auth'
import './App.css'

function App() {
  const [phoneNumber, setPhoneNumber] = useState('')
  const [flowType, setFlowType] = useState<'mobile' | 'desktop'>('mobile')
  const [isLoading, setIsLoading] = useState(false)
  const [authStatus, setAuthStatus] = useState<string>('')
  const [isMobileWeb, setIsMobileWeb] = useState(false)
  const [correlationId, setCorrelationId] = useState<string>('')

  const backendUrl = 'http://localhost:3000'

  useEffect(() => {
    const tempAuthenticator = new proveAuth.AuthenticatorBuilder().build()
    setIsMobileWeb(tempAuthenticator.isMobileWeb())
    setFlowType(tempAuthenticator.isMobileWeb() ? 'mobile' : 'desktop')
  }, [])

  const initializeAuth = async (phoneNumber: string, possessionType: string): Promise<any> => {
    const requestBody: any = {
      phoneNumber: phoneNumber,
      possessionType: possessionType,
    };

    if (possessionType === 'desktop') {
      requestBody.finalTargetUrl = window.location.origin;
    }

    const response = await fetch(`${backendUrl}/initialize`, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const result = await response.json();
    return result;
  }

  const verifyAuth = async (correlationId: string) => {
    try {
      const response = await fetch(`${backendUrl}/verify`, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          correlationId: correlationId,
        }),
      });
      const verifyResult = await response.json();
      return verifyResult;
    } catch (error) {
      console.error('Verify error:', error);
      return null;
    }
  }

  const clientFinished = async () => {
    setAuthStatus('Authentication completed! Verifying with backend...')
    
    if (correlationId) {
      const verifyResult = await verifyAuth(correlationId);
      if (verifyResult) {
        setAuthStatus(`Verification result: ${JSON.stringify(verifyResult)}`)
      } else {
        setAuthStatus('Authentication completed successfully!')
      }
    } else {
      setAuthStatus('Authentication completed successfully!')
    }
    
    setIsLoading(false)
  }

  const otpStart = async () => {
    setAuthStatus('OTP fallback initiated. Please check your SMS.')
    return { phoneNumber: phoneNumber }
  }

  const otpFinish = async (_otpError?: any) => {
    const userOtp = prompt('Please enter the OTP you received:')
    if (userOtp) {
      setAuthStatus(`OTP entered: ${userOtp}`)
      return {
        resultType: proveAuth.OtpFinishResultType.OnSuccess,
        input: { otp: userOtp }
      }
    }
    return {
      resultType: proveAuth.OtpFinishResultType.OnResendOtp
    }
  }

  const instantLink = async () => {
    setAuthStatus('Instant Link sent. Please check your mobile device.')
    return { phoneNumber: phoneNumber }
  }

  const startAuthentication = async () => {
    if (!phoneNumber.trim()) {
      setAuthStatus('Please enter a phone number')
      return
    }

    setIsLoading(true)
    setAuthStatus('Initializing authentication...')

    try {
      const unifyResult = await initializeAuth(phoneNumber, flowType)
      setAuthStatus('Unify request successful. Check response for next steps...')
      
      if (unifyResult.correlationId) {
        setCorrelationId(unifyResult.correlationId)
      }
      
      if (unifyResult.authToken) {
        setAuthStatus('Auth token received. Starting authentication flow...')

        let builder = new proveAuth.AuthenticatorBuilder()
          .withAuthFinishStep(clientFinished)

        if (isMobileWeb && flowType === 'mobile') {
          builder = builder
            .withMobileAuthImplementation(proveAuth.MobileAuthImplementation.Fetch)
            .withOtpFallback(otpStart, otpFinish);
        } else if (!isMobileWeb && flowType === 'desktop') {
          builder = builder
            .withRole(proveAuth.DeviceRole.Secondary)
            .withInstantLinkFallback(instantLink);
        }

        const authenticator = builder.build();
        await authenticator.authenticate(unifyResult.authToken);
        
        setAuthStatus('Authentication flow completed successfully!')
      } else {
        setAuthStatus(`Unify response: ${JSON.stringify(unifyResult)}`)
        setIsLoading(false)
      }

    } catch (error) {
      console.error('Authentication error:', error)
      setAuthStatus(`Error: ${error instanceof Error ? error.message : 'Unknown error'}`)
      setIsLoading(false)
    }
  }

  return (
    <div className="App">
      <h1>Prove Unify Authentication</h1>
      
      <div className="auth-form">
        <div className="form-group">
          <label htmlFor="phone">Phone Number:</label>
          <input
            id="phone"
            type="tel"
            value={phoneNumber}
            onChange={(e) => setPhoneNumber(e.target.value)}
            placeholder="+1234567890"
            disabled={isLoading}
          />
        </div>

        <div className="form-group">
          <label>Authentication Flow:</label>
          <div className="radio-group">
            <label>
              <input
                type="radio"
                value="mobile"
                checked={flowType === 'mobile'}
                onChange={(e) => setFlowType(e.target.value as 'mobile' | 'desktop')}
                disabled={isLoading}
              />
              Mobile (OTP)
            </label>
            <label>
              <input
                type="radio"
                value="desktop"
                checked={flowType === 'desktop'}
                onChange={(e) => setFlowType(e.target.value as 'mobile' | 'desktop')}
                disabled={isLoading}
              />
              Desktop (Instant Link)
            </label>
          </div>
        </div>

        <button 
          onClick={startAuthentication} 
          disabled={isLoading || !phoneNumber.trim()}
          className="auth-button"
        >
          {isLoading ? 'Authenticating...' : 'Start Authentication'}
        </button>
      </div>

      <div className="status-section">
        <h3>Status:</h3>
        <p className={`status ${authStatus.includes('Error') ? 'error' : 'info'}`}>
          {authStatus || 'Ready to authenticate'}
        </p>
        
      </div>

      <div className="device-info">
        <p>Detected device: {isMobileWeb ? 'Mobile Web' : 'Desktop'}</p>
        <p>Backend URL: {backendUrl}</p>
      </div>
    </div>
  )
}

export default App
