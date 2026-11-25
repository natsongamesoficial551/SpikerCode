param(
    [string]$Action = "status",
    [string]$Region = ""
)

Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes

function Get-ProtonWindow {
    $proc = Get-Process -Name ProtonVPN.Client -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $proc) { return $null }
    return [System.Windows.Automation.AutomationElement]::FromHandle($proc.MainWindowHandle)
}

function Get-VPNStatus {
    $win = Get-ProtonWindow
    if (-not $win) { return @{ running = $false; connected = $false; title = ""; description = ""; ip = "" } }
    $titleEl = $win.FindFirst([System.Windows.Automation.TreeScope]::Descendants, (New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::AutomationIdProperty, 'ConnectionCardTitle')))
    $descEl = $win.FindFirst([System.Windows.Automation.TreeScope]::Descendants, (New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::AutomationIdProperty, 'ConnectionCardDescription')))
    $protEl = $win.FindFirst([System.Windows.Automation.TreeScope]::Descendants, (New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::AutomationIdProperty, 'ProtectionTitle')))
    $ipEl = $win.FindFirst([System.Windows.Automation.TreeScope]::Descendants, (New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::AutomationIdProperty, 'ShowIpFlyoutButton')))
    $title = if ($titleEl) { $titleEl.Current.Name } else { "" }
    $desc = if ($descEl) { $descEl.Current.Name } else { "" }
    $prot = if ($protEl) { $protEl.Current.Name } else { "" }
    $ip = if ($ipEl) { $ipEl.Current.Name } else { "" }
    return @{ running = $true; connected = ($prot -eq "Protected" -or $title -ne ""); title = $title; description = $desc; protection = $prot; ip = $ip }
}

function Disconnect-VPN {
    $win = Get-ProtonWindow
    if (-not $win) { return @{ success = $false; error = "ProtonVPN not running" } }
    $btn = $win.FindFirst([System.Windows.Automation.TreeScope]::Descendants, (New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::AutomationIdProperty, 'ConnectionCardDisconnectButton')))
    if ($btn) {
        $inv = $btn.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern) -as [System.Windows.Automation.InvokePattern]
        if ($inv) { $inv.Invoke(); Start-Sleep -Seconds 2; return @{ success = $true } }
    }
    return @{ success = $false; error = "Disconnect button not found" }
}

function Connect-Region([string]$reg) {
    $win = Get-ProtonWindow
    if (-not $win) { return @{ success = $false; error = "ProtonVPN not running" } }
    $status = Get-VPNStatus
    if ($status.connected) { Disconnect-VPN | Out-Null; Start-Sleep -Seconds 2 }
    $autoId = if ([string]::IsNullOrWhiteSpace($reg) -or $reg -eq "fastest") { "Connect_to_Fastest" } else { "Connect_to_$($reg.ToUpper())" }
    $condList = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::ListItem)
    foreach ($it in $win.FindAll([System.Windows.Automation.TreeScope]::Descendants, $condList)) {
        if ($it.Current.Name -eq 'Countries') {
            $sel = $it.GetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern) -as [System.Windows.Automation.SelectionItemPattern]
            if ($sel) { $sel.Select() }; break
        }
    }
    Start-Sleep -Milliseconds 400
    $search = $win.FindFirst([System.Windows.Automation.TreeScope]::Descendants, (New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::AutomationIdProperty, 'SearchTextBox')))
    $vp = $null
    if ($search -and $reg -and $reg -ne "fastest") {
        $vp = $search.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern) -as [System.Windows.Automation.ValuePattern]
        if ($vp) { $vp.SetValue($reg); Start-Sleep -Milliseconds 500 }
    }
    $targetBtn = $null
    foreach ($b in $win.FindAll([System.Windows.Automation.TreeScope]::Descendants, (New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::Button)))) {
        if ($b.Current.AutomationId -eq $autoId -or ($autoId -eq "Connect_to_Fastest" -and $b.Current.AutomationId -like "*Fastest*")) { $targetBtn = $b; break }
    }
    if ($search -and $vp) { $vp.SetValue('') }
    if ($targetBtn) {
        $inv = $targetBtn.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern) -as [System.Windows.Automation.InvokePattern]
        if ($inv) {
            $inv.Invoke()
            for ($i = 0; $i -lt 15; $i++) {
                Start-Sleep -Seconds 1
                $cur = Get-VPNStatus
                if ($cur.connected -and $cur.protection -eq "Protected") { return @{ success = $true; title = $cur.title; ip = $cur.ip } }
            }
            return @{ success = $true; note = "Connection initiated" }
        }
    }
    return @{ success = $false; error = "Button $autoId not found" }
}

switch ($Action.ToLower()) {
    "status"     { (Get-VPNStatus) | ConvertTo-Json -Compress }
    "disconnect" { (Disconnect-VPN) | ConvertTo-Json -Compress }
    "connect"    { (Connect-Region $Region) | ConvertTo-Json -Compress }
    "rotate"     { (Connect-Region $Region) | ConvertTo-Json -Compress }
    default      { @{ error = "Unknown action: $Action" } | ConvertTo-Json -Compress }
}
